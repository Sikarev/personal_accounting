package httpapi

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"personal-accounting/api/internal/auth"
	"personal-accounting/api/internal/db/dbgen"
	"personal-accounting/api/internal/oapi"
	"personal-accounting/api/internal/problem"
)

const (
	// inviteTTL — срок действия ссылки-приглашения (requirements.md, 5.3).
	inviteTTL = 7 * 24 * time.Hour
	// invitePath — маршрут фронтенда, на который ведёт ссылка-приглашение.
	invitePath = "/invite"
	// maxActiveInvites — активных приглашений на семью. Больше обычной семье
	// не нужно, а без предела владелец (или украденная сессия) копил бы
	// бессрочно действующие ссылки.
	maxActiveInvites = 20
	// maxInvitesPerDay — приглашений, созданных одним пользователем в семье
	// за сутки (окно скользящее). Считается по таблице, а не в памяти:
	// приглашения и так хранятся, а счёт переживает перезапуск.
	maxInvitesPerDay = 30
	inviteDayWindow  = 24 * time.Hour
)

// invalidInviteToken — неизвестный, использованный, отозванный или истекший
// токен приглашения. Причина не раскрывается, как у токенов из писем.
func invalidInviteToken(field string) *problem.Problem {
	return problem.Validation(problem.FieldError{
		Field: field, Code: "invalid_token", Message: "Приглашение недействительно или устарело.",
	})
}

func (s *server) CreateFamilyInvite(ctx context.Context, _ oapi.CreateFamilyInviteRequestObject) (oapi.CreateFamilyInviteResponseObject, error) {
	p := currentUser(ctx)
	now := s.now()
	// До микросекунд, как хранит Postgres: иначе срок в ответе на создание
	// отличался бы от срока в списке и в просмотре.
	expires := now.Add(inviteTTL).Truncate(time.Microsecond)
	token, hash := auth.NewToken()
	var id uuid.UUID
	// Под блокировкой состава семьи: проверка роли и лимита активных
	// приглашений не разделяется одновременным созданием или понижением.
	err := s.inFamilyTx(ctx, p.FamilyID, func(q *dbgen.Queries) error {
		if err := requireOwner(ctx, q, p); err != nil {
			return err
		}
		u, err := q.GetUserForEmail(ctx, p.UserID)
		if err != nil {
			return fmt.Errorf("get user: %w", err)
		}
		if u.EmailVerifiedAt == nil {
			return problem.Forbidden(problem.CodeEmailNotVerified, "Чтобы приглашать в семью, подтвердите e-mail.")
		}
		c, err := q.CountFamilyInvites(ctx, dbgen.CountFamilyInvitesParams{
			Now: now, UserID: p.UserID, Since: now.Add(-inviteDayWindow), FamilyID: p.FamilyID,
		})
		if err != nil {
			return fmt.Errorf("count family invites: %w", err)
		}
		if c.Active >= maxActiveInvites {
			return problem.Conflict(problem.CodeTooManyInvites, "Слишком много действующих приглашений: отзовите ненужные.")
		}
		if c.Recent >= maxInvitesPerDay {
			// Повторить можно, когда самое раннее из учтённых выйдет из окна.
			return problem.TooManyRequests(c.OldestRecent.Add(inviteDayWindow).Sub(now))
		}
		id, err = q.CreateFamilyInvite(ctx, dbgen.CreateFamilyInviteParams{
			FamilyID: p.FamilyID, TokenHash: hash, CreatedBy: &p.UserID, Now: now, ExpiresAt: expires,
		})
		if err != nil {
			return fmt.Errorf("create family invite: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return oapi.CreateFamilyInvite201JSONResponse{
		Id: id, Url: s.emailLink(invitePath, token), ExpiresAt: expires.UTC(),
	}, nil
}

func (s *server) ListFamilyInvites(ctx context.Context, _ oapi.ListFamilyInvitesRequestObject) (oapi.ListFamilyInvitesResponseObject, error) {
	p := currentUser(ctx)
	if err := requireOwner(ctx, s.q, p); err != nil {
		return nil, err
	}
	rows, err := s.q.ListActiveFamilyInvites(ctx, dbgen.ListActiveFamilyInvitesParams{FamilyID: p.FamilyID, Now: s.now()})
	if err != nil {
		return nil, fmt.Errorf("list family invites: %w", err)
	}
	items := make([]oapi.FamilyInvite, 0, len(rows))
	for _, r := range rows {
		inv := oapi.FamilyInvite{Id: r.ID, CreatedAt: r.CreatedAt.UTC(), ExpiresAt: r.ExpiresAt.UTC()}
		if r.CreatedBy != nil && r.CreatedByName != nil {
			inv.CreatedBy = &oapi.TransactionUser{Id: *r.CreatedBy, Name: *r.CreatedByName}
		}
		items = append(items, inv)
	}
	return oapi.ListFamilyInvites200JSONResponse{Items: items}, nil
}

func (s *server) RevokeFamilyInvite(ctx context.Context, req oapi.RevokeFamilyInviteRequestObject) (oapi.RevokeFamilyInviteResponseObject, error) {
	p := currentUser(ctx)
	if err := requireOwner(ctx, s.q, p); err != nil {
		return nil, err
	}
	n, err := s.q.RevokeFamilyInvite(ctx, dbgen.RevokeFamilyInviteParams{Now: s.now(), FamilyID: p.FamilyID, ID: req.InviteId})
	if err != nil {
		return nil, fmt.Errorf("revoke family invite: %w", err)
	}
	if n == 0 {
		// Уже отозвано или использовано — 204 (идемпотентно); нет в семье — 404.
		exists, err := s.q.FamilyInviteExists(ctx, dbgen.FamilyInviteExistsParams{FamilyID: p.FamilyID, ID: req.InviteId})
		if err != nil {
			return nil, fmt.Errorf("family invite exists: %w", err)
		}
		if !exists {
			return nil, problem.NotFound("Приглашение не найдено.")
		}
	}
	return oapi.RevokeFamilyInvite204Response{}, nil
}

func (s *server) PreviewInvite(ctx context.Context, req oapi.PreviewInviteRequestObject) (oapi.PreviewInviteResponseObject, error) {
	inv, err := s.q.GetActiveInvite(ctx, dbgen.GetActiveInviteParams{TokenHash: auth.HashToken(req.Params.Token), Now: s.now()})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, invalidInviteToken("token")
	}
	if err != nil {
		return nil, fmt.Errorf("get invite: %w", err)
	}
	return oapi.PreviewInvite200JSONResponse{
		FamilyName: inv.FamilyName, InvitedBy: inv.InvitedBy, ExpiresAt: inv.ExpiresAt.UTC(),
	}, nil
}

// errMembershipChanged — семья пользователя сменилась между чтением и
// блокировкой (он одновременно вышел или принял другое приглашение).
var errMembershipChanged = errors.New("membership changed while locking")

func (s *server) AcceptInvite(ctx context.Context, req oapi.AcceptInviteRequestObject) (oapi.AcceptInviteResponseObject, error) {
	p := currentUser(ctx)
	if retry, ok := s.inviteAcceptPerUser.Allow(p.UserID.String()); !ok {
		return nil, problem.TooManyRequests(retry)
	}
	hash := auth.HashToken(req.Body.Token)
	confirm := req.Body.ConfirmDataLoss != nil && *req.Body.ConfirmDataLoss

	// Семью приглашения узнаём до транзакции: её нужно заблокировать
	// вместе с прежней семьёй пользователя, а порядок блокировок — по id.
	inv, err := s.q.GetActiveInvite(ctx, dbgen.GetActiveInviteParams{TokenHash: hash, Now: s.now()})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, invalidInviteToken("token")
	}
	if err != nil {
		return nil, fmt.Errorf("get invite: %w", err)
	}

	// Семья пользователя могла смениться, пока запрос ждал блокировки, —
	// тогда повторяем с новой. Больше пары попыток не бывает на практике.
	oldFamily := p.FamilyID
	for attempt := 0; ; attempt++ {
		err = s.acceptInviteTx(ctx, p.UserID, oldFamily, inv.FamilyID, hash, confirm)
		if !errors.Is(err, errMembershipChanged) || attempt == 2 {
			break
		}
		m, err := s.q.GetMembership(ctx, p.UserID)
		if err != nil {
			return nil, fmt.Errorf("get membership: %w", err)
		}
		oldFamily = m.FamilyID
	}
	if err != nil {
		return nil, err
	}
	me, err := s.me(ctx, p.UserID, inv.FamilyID)
	if err != nil {
		return nil, err
	}
	return oapi.AcceptInvite200JSONResponse(me), nil
}

// acceptInviteTx — принятие приглашения существующим пользователем (решение
// Q1): его семья oldFamily удаляется целиком, он становится member семьи
// target. Обе семьи блокируются (LockFamilyMembers) по возрастанию id: два
// встречных принятия (A принимает приглашение в семью B, B — в семью A) не
// заблокируют друг друга навсегда.
func (s *server) acceptInviteTx(ctx context.Context, userID, oldFamily, target uuid.UUID, hash []byte, confirm bool) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)

	first, second := oldFamily, target
	if second.String() < first.String() {
		first, second = second, first
	}
	for _, id := range []uuid.UUID{first, second} {
		if err := q.LockFamilyMembers(ctx, id); err != nil {
			return fmt.Errorf("lock family members: %w", err)
		}
		if first == second {
			break // одна и та же семья — блокировки одной достаточно
		}
	}
	m, err := q.GetMembership(ctx, userID)
	if err != nil {
		return fmt.Errorf("get membership: %w", err)
	}
	if m.FamilyID != oldFamily {
		return errMembershipChanged
	}
	if oldFamily == target {
		return problem.Conflict(problem.CodeAlreadyMember, "Вы уже состоите в этой семье.")
	}
	counts, err := q.CountFamilyMembers(ctx, oldFamily)
	if err != nil {
		return fmt.Errorf("count family members: %w", err)
	}
	if counts.Members > 1 {
		return problem.Conflict(problem.CodeNotSoleMember, "В вашей семье есть другие участники: сначала выйдите из неё.")
	}
	// Строку семьи блокируем до проверки данных: вставка счёта или операции
	// берёт на неё FOR KEY SHARE (внешний ключ), поэтому одновременный запрос
	// того же пользователя не добавит данные между проверкой и удалением.
	if err := q.LockFamilyRow(ctx, oldFamily); err != nil {
		return fmt.Errorf("lock family row: %w", err)
	}
	hasData, err := q.FamilyHasData(ctx, oldFamily)
	if err != nil {
		return fmt.Errorf("family has data: %w", err)
	}
	if hasData && !confirm {
		return problem.Conflict(problem.CodeFamilyHasData, "В вашей семье есть счета и операции: они будут удалены.")
	}
	inviteID, err := q.ConsumeFamilyInvite(ctx, dbgen.ConsumeFamilyInviteParams{
		Now: s.now(), UserID: userID, FamilyID: target, TokenHash: hash,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		// Использовано или отозвано, пока запрос ждал блокировки.
		return invalidInviteToken("token")
	}
	if err != nil {
		return fmt.Errorf("consume family invite: %w", err)
	}
	// Каскадом уходят счета, категории, операции, журнал, приглашения
	// и членство пользователя (data-model.md, «Удаление»).
	if err := q.DeleteFamily(ctx, oldFamily); err != nil {
		return fmt.Errorf("delete family: %w", err)
	}
	if err := s.joinFamily(ctx, q, target, userID, inviteID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// joinFamily добавляет пользователя в семью с ролью member и пишет журнал.
// Вызывается под блокировкой состава семьи, приглашение уже погашено.
func (s *server) joinFamily(ctx context.Context, q *dbgen.Queries, familyID, userID, inviteID uuid.UUID) error {
	if err := q.AddFamilyMember(ctx, dbgen.AddFamilyMemberParams{
		FamilyID: familyID, UserID: userID, Role: dbgen.FamilyRoleMember,
	}); err != nil {
		return fmt.Errorf("add family member: %w", err)
	}
	return s.writeMemberAudit(ctx, q, familyID, userID, userID, dbgen.AuditActionCreate, nil,
		&memberSnapshot{UserID: userID, Role: dbgen.FamilyRoleMember, InviteID: &inviteID})
}

// consumeInviteForRegistration погашает приглашение при регистрации
// (в её транзакции) и добавляет нового пользователя в семью.
// Недействительное приглашение — 422 у поля inviteToken.
func (s *server) consumeInviteForRegistration(ctx context.Context, q *dbgen.Queries, familyID, userID uuid.UUID, hash []byte) error {
	if err := q.LockFamilyMembers(ctx, familyID); err != nil {
		return fmt.Errorf("lock family members: %w", err)
	}
	inviteID, err := q.ConsumeFamilyInvite(ctx, dbgen.ConsumeFamilyInviteParams{
		Now: s.now(), UserID: userID, FamilyID: familyID, TokenHash: hash,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return invalidInviteToken("inviteToken")
	}
	if err != nil {
		return fmt.Errorf("consume family invite: %w", err)
	}
	return s.joinFamily(ctx, q, familyID, userID, inviteID)
}

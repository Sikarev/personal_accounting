// Все строки интерфейса. Новые тексты добавляем сюда, в компонентах — только `t.раздел.ключ`.
// Тон — по docs/ux.md, раздел 5: на «вы», без восклицательных знаков, кнопки — глаголы.

export const ru = {
  app: {
    name: 'Домашняя бухгалтерия',
  },
  nav: {
    label: 'Основное меню',
    home: 'Главная',
    transactions: 'Операции',
    reports: 'Отчёты',
    accounts: 'Счета',
    settings: 'Настройки',
    more: 'Ещё',
    addTransaction: 'Добавить операцию',
  },
  common: {
    close: 'Закрыть',
    undo: 'Отменить',
    loading: 'Загрузка…',
  },
  // Состояние «Нет сети» (ux.md, §4) и обновление версии приложения (PWA).
  network: {
    offlineTitle: 'Нет соединения',
    offlineDescription: 'Изменения пока не сохраняются.',
    submitBlocked: 'Нет соединения — отправить пока не получится. Введённое останется в форме.',
    actionBlocked: 'Нет соединения. Повторите, когда связь появится.',
    sessionOffline: 'Приложение откроется, когда связь появится.',
    updateReady: 'Доступна новая версия приложения.',
    update: 'Обновить',
    // Новую версию включили в другой вкладке: эту перезагружает только сам пользователь.
    updatedElsewhere: 'Приложение обновлено — перезагрузите страницу.',
    reload: 'Перезагрузить',
  },
  dates: {
    today: 'Сегодня',
    yesterday: 'Вчера',
    // Открытый с одной стороны период: «с 1 ноября», «по 15 ноября 2025».
    since: (date: string) => `с ${date}`,
    until: (date: string) => `по ${date}`,
    // Названия месяцев: для подписи периода («Ноябрь 2026») и для «в …» («в ноябре»).
    months: [
      'Январь',
      'Февраль',
      'Март',
      'Апрель',
      'Май',
      'Июнь',
      'Июль',
      'Август',
      'Сентябрь',
      'Октябрь',
      'Ноябрь',
      'Декабрь',
    ],
    // Короткие названия месяцев — подписи осей графиков, где на месяц 20–30 px.
    monthsShort: [
      'янв',
      'фев',
      'мар',
      'апр',
      'май',
      'июн',
      'июл',
      'авг',
      'сен',
      'окт',
      'ноя',
      'дек',
    ],
    monthsIn: [
      'январе',
      'феврале',
      'марте',
      'апреле',
      'мае',
      'июне',
      'июле',
      'августе',
      'сентябре',
      'октябре',
      'ноябре',
      'декабре',
    ],
  },
  pages: {
    accounts: {
      emptyTitle: 'Создайте первый счёт',
      emptyDescription:
        'Карты, наличные и вклады — общие для семьи и личные, которые видите только вы.',
    },
    more: {
      accountsDescription: 'Карты, наличные, вклады',
      settingsDescription: 'Категории, семья, профиль',
    },
    notFound: {
      title: 'Такой страницы нет',
      description: 'Возможно, ссылка устарела. Начните с главной.',
      action: 'Перейти на главную',
    },
  },
  // Экран «Счета», формы счёта, AccountPicker, выбор цвета.
  accounts: {
    create: 'Создать счёт',
    total: 'Всего на счетах',
    shared: 'Общие',
    private: 'Личные',
    privateHint: 'Их видите только вы',
    listLabel: (group: string) => `${group} счета`,
    archive: (count: number) => `Архив (${count})`,
    excluded: 'не в общем балансе',
    types: {
      cash: 'Наличные',
      card: 'Карта',
      bank_account: 'Банковский счёт',
      deposit: 'Вклад',
      credit_card: 'Кредитная карта',
      other: 'Другое',
    },
    colors: {
      none: 'Без цвета',
      blue: 'Синий',
      cyan: 'Голубой',
      teal: 'Бирюзовый',
      green: 'Зелёный',
      lime: 'Салатовый',
      yellow: 'Жёлтый',
      orange: 'Оранжевый',
      red: 'Красный',
      pink: 'Розовый',
      grape: 'Пурпурный',
      violet: 'Фиолетовый',
      indigo: 'Индиго',
      gray: 'Серый',
    },
    form: {
      createTitle: 'Новый счёт',
      editTitle: 'Изменить счёт',
      name: 'Название',
      type: 'Тип',
      currency: 'Валюта',
      initialBalance: 'Начальный остаток',
      initialBalanceHint: 'Сколько денег на счёте сейчас. Может быть отрицательным',
      visibility: 'Кто видит счёт',
      visibilityShared: 'Общий',
      visibilitySharedHint: 'Видят все участники семьи',
      visibilityPrivate: 'Личный',
      visibilityPrivateHint: 'Видите только вы',
      includeInTotal: 'Учитывать в общем балансе',
      color: 'Цвет',
      readOnlyHint: 'Валюту и видимость после создания не изменить',
      nameRequired: 'Введите название',
      submitCreate: 'Создать счёт',
      submitEdit: 'Сохранить',
      moreSettings: 'Ещё настройки',
      presetsLabel: 'Быстрый выбор',
    },
    actions: {
      adjust: 'Корректировать остаток',
      archive: 'Архивировать',
      unarchive: 'Вернуть',
      unarchiveLong: 'Вернуть из архива',
      delete: 'Удалить',
      moveUp: 'Выше',
      moveDown: 'Ниже',
      orderLabel: 'Порядок в группе',
    },
    adjust: {
      title: 'Корректировка остатка',
      current: 'Остаток в приложении',
      actual: 'Фактический остаток',
      actualHint: 'Сколько денег на счёте на самом деле. Разницу запишем операцией-корректировкой',
      submit: 'Исправить остаток',
      done: 'Остаток исправлен:',
      unchanged: 'Остаток не изменился',
      undoFailed: 'Не удалось отменить корректировку',
    },
    toasts: {
      archived: (name: string) => `Счёт «${name}» в архиве`,
      unarchived: (name: string) => `Счёт «${name}» возвращён из архива`,
      deleted: (name: string) => `Счёт «${name}» удалён`,
      restoreFailed: (name: string) => `Не удалось вернуть счёт «${name}»`,
      hasTransactions: 'На счёте уже есть операции, удалить его нельзя. Его можно архивировать.',
    },
    loadError: 'Не удалось загрузить счета',
    picker: {
      label: 'Счёт',
      title: 'Выберите счёт',
      empty: 'Нет счетов',
    },
  },
  // Перетаскивание (SortableList): подсказки и объявления для экранного диктора.
  sortable: {
    roleDescription: 'перемещаемый элемент',
    handle: (name: string) => `Переместить «${name}»`,
    instructions:
      'Чтобы переместить, нажмите пробел или Enter, затем стрелки вверх и вниз. Пробел или Enter — поставить, Escape — отменить.',
    picked: (name: string, pos: number, total: number) =>
      `«${name}» взят. Позиция ${pos} из ${total}.`,
    moved: (name: string, pos: number, total: number) => `«${name}»: позиция ${pos} из ${total}.`,
    dropped: (name: string, pos: number, total: number) =>
      `«${name}» поставлен на позицию ${pos} из ${total}.`,
    cancelled: (name: string) => `Перемещение отменено, «${name}» на прежнем месте.`,
  },
  moneyInput: {
    invalid: 'Введите сумму цифрами, например 1 250,50',
    tooLarge: 'Слишком большая сумма',
    integerOnly: 'В этой валюте сумма без дробной части',
    tooManyDecimals: (digits: number) => `Не больше ${digits} знаков после запятой`,
  },
  // Поле суммы с калькулятором (AmountInput).
  amountInput: {
    required: 'Введите сумму',
    notPositive: 'Сумма должна быть больше нуля',
    divisionByZero: 'На ноль делить нельзя',
    invalidExpression: 'Не получается посчитать. Проверьте знаки и скобки',
    calculator: 'Калькулятор',
    operatorsLabel: 'Знаки для расчёта',
    operators: {
      plus: 'Плюс',
      minus: 'Минус',
      times: 'Умножить',
      divide: 'Разделить',
      open: 'Открывающая скобка',
      close: 'Закрывающая скобка',
    },
  },
  // Выбор даты операции (DateQuickPicker).
  datePicker: {
    label: 'Дата',
    other: 'Другой день',
    apply: 'Выбрать дату',
    invalid: 'Выберите дату',
  },
  // Операции: общая форма создания и правки (TransactionForm), тосты.
  transactions: {
    kindLabel: 'Вид операции',
    kinds: { expense: 'Расход', income: 'Доход', transfer: 'Перевод' },
    amount: 'Сумма',
    fromAmount: 'Списано',
    toAmount: 'Зачислено',
    account: 'Счёт',
    from: 'Откуда',
    to: 'Куда',
    comment: 'Комментарий',
    rate: (rate: string) => `Курс: ${rate}`,
    submit: {
      expense: 'Сохранить расход',
      income: 'Сохранить доход',
      transfer: 'Сохранить перевод',
    },
    errors: {
      categoryRequired: 'Выберите категорию',
      toAmountRequired: 'Введите сумму зачисления',
    },
    noAccounts: {
      title: 'Сначала создайте счёт',
      description: 'Операции вносятся на счёт: карту, наличные или вклад.',
      action: 'Создать счёт',
    },
    transferNeedsTwo: {
      title: 'Для перевода нужно два счёта',
      description: 'Перевод — это движение денег между вашими счетами. Создайте второй счёт.',
      action: 'Создать счёт',
    },
    loadError: 'Не удалось загрузить счета и категории',
    readonly: {
      adjustment: 'Корректировку остатка нельзя изменить. Если она лишняя, удалите её.',
      notEditable:
        'Эту операцию может изменить только владелец личного счёта, на который она записана.',
    },
    toasts: {
      expense: (amount: string, category: string) => `Расход ${amount} · ${category}`,
      income: (amount: string, category: string) => `Доход ${amount} · ${category}`,
      transfer: (amount: string, from: string, to: string) => `Перевод ${amount} · ${from} → ${to}`,
      undoFailed: 'Не удалось отменить операцию',
    },
  },
  quickAdd: {
    title: 'Новая операция',
  },
  // Главная: общий баланс, счета, последние операции и форма быстрого ввода (desktop).
  home: {
    balanceTitle: 'Всего на счетах',
    accountsCount: { one: 'счёт', few: 'счёта', many: 'счетов' },
    noActiveAccounts: 'Активных счетов нет — все в архиве.',
    allAccounts: 'Все счета',
    accountsLoadError: 'Не удалось загрузить счета.',
    recentTitle: 'Последние операции',
    allTransactions: 'Все операции',
    recentLoadError: 'Не удалось загрузить операции.',
    emptyTitle: 'Здесь появятся ваши операции',
    emptyDescriptionMobile: 'Расходы, доходы и переводы — по дням, последние сверху.',
    emptyDescriptionDesktop: 'Внесите первую в форме «Новая операция» на этой странице.',
    focusForm: 'Ввести операцию',
    formTitle: 'Новая операция',
  },
  // Общий баланс в рублях и эквивалент валютного счёта (главная, «Счета»).
  balance: {
    // Для экранного диктора перед «≈ 46 175 ₽»: знак «≈» он читает по-разному.
    approximately: 'примерно',
    // «Включая 500 $ и 1 200 € по курсу ЦБ»: суммы — между началом и концом.
    includesStart: 'Включая',
    includesEnd: 'по курсу ЦБ',
    and: 'и',
    // «Не входит в итог: 1 200 € — нет курса ЦБ».
    withoutRateStart: (count: number) => (count > 1 ? 'Не входят в итог:' : 'Не входит в итог:'),
    withoutRateEnd: '— нет курса ЦБ',
  },
  // Онбординг на главной: первый счёт, затем — где вносить операции.
  onboarding: {
    title: 'Создайте первый счёт',
    lead: 'Счёт — где лежат деньги: карта, наличные, вклад. Для начала хватит одного, остальные можно добавить потом в разделе «Счета».',
    // Быстрые варианты: заполняют название и тип счёта.
    presets: {
      card: 'Карта',
      cash: 'Наличные',
      creditCard: 'Кредитная карта',
    },
    introTitle: 'Готово, счёт создан',
    introHintMobile: 'Операции вносятся кнопкой «+» внизу экрана.',
    introHintDesktop:
      'Операции вносятся в форме «Новая операция» на этой странице или кнопкой «Добавить операцию» в меню слева.',
    addFirst: 'Внести первую операцию',
    dismiss: 'Понятно',
  },
  auth: {
    tagline: 'Учёт личных и семейных финансов',
    modeLabel: 'Вход или регистрация',
    demo: {
      title: 'Демо-версия',
      text: 'Вводите вымышленные суммы и придумайте отдельный пароль. Данные могут быть удалены без предупреждения.',
    },
    fields: {
      name: 'Имя',
      email: 'E-mail',
      password: 'Пароль',
      newPassword: 'Новый пароль',
      passwordHint: 'Не меньше 8 символов',
    },
    showPassword: 'Показать пароль',
    login: {
      title: 'Вход',
      tab: 'Вход',
      submit: 'Войти',
      forgotPassword: 'Забыли пароль?',
    },
    register: {
      title: 'Регистрация',
      tab: 'Регистрация',
      submit: 'Создать аккаунт',
      // Подпись согласия собирается из частей: две ссылки внутри текста.
      consentStart: 'Принимаю ',
      consentTerms: 'пользовательское соглашение',
      consentMiddle: ' и даю согласие на ',
      consentPrivacy: 'обработку персональных данных',
      opensInNewTab: '(откроется в новой вкладке)',
    },
    validation: {
      nameRequired: 'Введите имя',
      emailRequired: 'Введите e-mail',
      emailInvalid: 'Проверьте адрес: в нём должны быть @ и домен',
      emailTaken: 'Этот e-mail уже зарегистрирован. Войдите или восстановите пароль',
      passwordRequired: 'Введите пароль',
      passwordTooShort: 'Пароль должен быть не короче 8 символов',
      passwordTooLong: 'Пароль должен быть не длиннее 128 символов',
      consentRequired: 'Чтобы создать аккаунт, примите условия',
    },
    forgot: {
      title: 'Восстановление пароля',
      description:
        'Укажите e-mail, с которым вы регистрировались, — пришлём ссылку для нового пароля.',
      submit: 'Отправить ссылку',
      sentTitle: 'Проверьте почту',
      sentDescription: (email: string) =>
        `Если аккаунт с адресом ${email} есть, мы отправили на него письмо со ссылкой. Ссылка действует 1 час.`,
      sentHint: 'Письма нет? Проверьте папку «Спам» или укажите другой адрес.',
      otherEmail: 'Указать другой e-mail',
      backToLogin: 'Вернуться ко входу',
    },
    reset: {
      title: 'Новый пароль',
      description:
        'Придумайте новый пароль. После сохранения вы войдёте в приложение, а на остальных устройствах нужно будет войти заново.',
      submit: 'Сохранить пароль',
      success: 'Пароль изменён, вы вошли в приложение',
      invalidTitle: 'Ссылка недействительна',
      invalidDescription:
        'Ссылка устарела или уже использована. Запросите новое письмо — ссылка в нём действует 1 час.',
      requestNew: 'Запросить новое письмо',
    },
    verify: {
      checkingTitle: 'Проверяем ссылку…',
      successTitle: 'E-mail подтверждён',
      successDescription: 'Спасибо, адрес подтверждён. Можно продолжать.',
      invalidTitle: 'Ссылка недействительна',
      invalidSignedIn:
        'Ссылка устарела или уже использована. Новое письмо можно отправить с главной.',
      invalidGuest:
        'Ссылка устарела или уже использована. Войдите — и на главной можно будет отправить новое письмо.',
      alreadyTitle: 'Адрес уже подтверждён',
      alreadyDescription: 'Этот e-mail уже подтверждён, ничего делать не нужно.',
      errorTitle: 'Не удалось подтвердить e-mail',
      toHome: 'Перейти на главную',
      toLogin: 'Войти',
    },
    // Подтверждение смены адреса по ссылке из письма (/confirm-email).
    confirmEmail: {
      checkingTitle: 'Проверяем ссылку…',
      successTitle: 'Адрес изменён',
      successDescription: 'Теперь входите в приложение с новым адресом.',
      invalidTitle: 'Ссылка недействительна или устарела',
      invalidDescription:
        'Ссылка могла устареть или уже использована. Запросите смену адреса ещё раз в профиле — ссылка из нового письма действует 24 часа.',
      takenTitle: 'Этот адрес уже занят другим аккаунтом',
      takenDescription: 'Адрес не изменился. В профиле можно указать другой.',
      errorTitle: 'Не удалось изменить адрес',
      toProfile: 'Перейти в профиль',
      toLogin: 'Войти',
    },
    banner: {
      title: 'Подтвердите e-mail',
      description: (email: string) => `Письмо со ссылкой отправлено на ${email}.`,
      resend: 'Отправить ещё раз',
      resent: (email: string) => `Письмо отправлено на ${email}`,
      hide: 'Скрыть напоминание',
    },
    logout: 'Выйти',
    session: {
      errorTitle: 'Не удалось загрузить приложение',
    },
  },
  settings: {
    categoriesDescription: 'Расходы и доходы, подкатегории',
    profileDescription: 'Имя, e-mail, пароль, часовой пояс, тема',
    dataDescription: 'Скачать все операции, счета и категории',
    familyDescription: 'Участники, приглашения, выход из семьи',
    back: 'Назад к настройкам',
  },
  data: {
    title: 'Данные',
    archiveTitle: 'Все данные одним архивом',
    archiveText:
      'Архив .zip с тремя таблицами: счета, категории и все операции за всё время. Таблицы в формате CSV — их открывают Excel, LibreOffice и Google Таблицы.',
    familyNote:
      'В архив попадает то же, что вы видите в приложении: личных счетов других участников семьи в нём нет.',
    download: 'Скачать архив',
    limit: 'Архив можно скачать до 10 раз в час.',
    feedHint:
      'Нужны только некоторые операции? Отберите их фильтрами в ленте и нажмите «Скачать CSV».',
    feedLink: 'Перейти к операциям',
  },
  // Скачивание файлов (экспорт): ошибки показываются тостом.
  download: {
    failed: 'Не удалось скачать файл',
    busy: (wait: string) =>
      `Выгрузка уже идёт или их было слишком много. Попробуйте через ${wait}.`,
    busyLater: 'Выгрузка уже идёт или их было слишком много. Попробуйте немного позже.',
    seconds: { one: 'секунду', few: 'секунды', many: 'секунд' },
  },
  // «Настройки → Семья»: участники, роли, приглашения, выход.
  family: {
    title: 'Семья',
    members: {
      title: 'Участники',
      description: 'Владельцы приглашают и исключают участников и назначают роли.',
      you: 'вы',
      roles: { owner: 'Владелец', member: 'Участник' },
      alone:
        'Пока в семье только вы. Пригласите близких: общие счета и операции видят все участники, личные — только их владелец.',
      loadError: 'Не удалось загрузить участников.',
      actions: (name: string) => `Действия с участником ${name}`,
      makeOwner: 'Сделать владельцем',
      makeMember: 'Сделать участником',
      remove: 'Исключить из семьи…',
      madeOwner: (name: string) => `${name} теперь владелец семьи`,
      madeMember: (name: string) => `${name} теперь участник семьи`,
      youMember: 'Теперь вы участник семьи',
      roleFailed: 'Не удалось изменить роль',
      gone: 'Этого участника уже нет в семье. Список обновлён.',
    },
    remove: {
      title: 'Исключение из семьи',
      lead: (name: string) =>
        `${name} больше не увидит общие счета и операции семьи. Для участника будет создана новая пустая семья.`,
      personal: 'Личные счета участника останутся в архиве этой семьи и не будут видны никому.',
      transfers:
        'Переводы между его личными и общими счетами останутся, но изменить их будет нельзя.',
      operations: 'Операции, которые участник внёс в общие счета, останутся.',
      back: 'Вернуть участника можно только новым приглашением.',
      submit: 'Исключить из семьи',
      done: (name: string) => `${name} больше не в семье`,
    },
    leave: {
      title: 'Выход из семьи',
      text: 'Общие счета и операции останутся у остальных участников.',
      open: 'Выйти из семьи…',
      soleOwner:
        'Вы единственный владелец. Чтобы выйти, сначала сделайте владельцем другого участника.',
      sheetTitle: 'Выйти из семьи',
      newFamily: 'Вы окажетесь в новой пустой семье — счета и операции нужно будет завести заново.',
      personal:
        'Ваши личные счета останутся в архиве этой семьи: их не увидит никто, в том числе вы.',
      transfers:
        'Переводы между вашими личными и общими счетами останутся у семьи, но изменить их будет нельзя.',
      back: 'Вернуться можно только по новому приглашению.',
      exportHint: 'Перед выходом можно скачать архив всего, что вы видите.',
      download: 'Скачать архив',
      submit: 'Выйти из семьи',
      done: 'Вы вышли из семьи. Теперь у вас своя семья',
    },
    invites: {
      title: 'Приглашения',
      description:
        'Отправьте ссылку близкому человеку: по ней он зарегистрируется или войдёт и окажется в вашей семье.',
      create: 'Пригласить в семью',
      linkLabel: 'Ссылка-приглашение',
      linkHint:
        'Ссылка действует 7 дней и сработает один раз. Мы показываем её только сейчас — скопируйте и отправьте.',
      copy: 'Скопировать',
      copied: 'Ссылка скопирована',
      copyFailed: 'Не удалось скопировать. Выделите ссылку и скопируйте вручную',
      share: 'Поделиться',
      shareTitle: 'Приглашение в семью',
      activeTitle: 'Действующие приглашения',
      none: 'Действующих приглашений нет.',
      createdBy: (name: string) => `Создал(а) ${name}`,
      deletedAuthor: 'удалённый участник',
      until: (date: string) => `Действует до ${date}`,
      revoke: 'Отозвать',
      revokeLabel: (date: string) => `Отозвать приглашение, действующее до ${date}`,
      revoked: 'Приглашение отозвано',
      revokeFailed: 'Не удалось отозвать приглашение',
      loadError: 'Не удалось загрузить приглашения.',
      unverifiedTitle: 'Подтвердите e-mail, чтобы приглашать',
      unverified: (email: string) =>
        `Приглашать в семью можно после подтверждения адреса. Письмо со ссылкой мы отправили на ${email}.`,
      resend: 'Отправить письмо ещё раз',
    },
  },
  // Экран по ссылке-приглашению (/invite#token=…) и регистрация по приглашению.
  invite: {
    checking: 'Проверяем приглашение…',
    title: (family: string) => `Вас приглашают в семью «${family}»`,
    invitedBy: (name: string) => `Пригласил(а) ${name}.`,
    until: (date: string) => `Ссылка действует до ${date}.`,
    about:
      'В семье общие счета и операции видят все участники, а личные счета — только их владелец.',
    register: 'Зарегистрироваться',
    haveAccount: 'У меня есть аккаунт',
    signedInAs: (name: string, email: string) => `Вы вошли как ${name} (${email}).`,
    accept: 'Вступить в семью',
    invalidTitle: 'Приглашение недействительно',
    invalidDescription:
      'Ссылка устарела, уже использована или отозвана — попросите новую у того, кто вас пригласил.',
    errorTitle: 'Не удалось открыть приглашение',
    alreadyMemberTitle: 'Вы уже в этой семье',
    alreadyMemberText: 'Ничего делать не нужно: счета и операции семьи уже у вас.',
    toHome: 'Перейти на главную',
    notSoleMemberTitle: 'Сначала выйдите из своей семьи',
    notSoleMemberText:
      'В вашей семье есть другие участники. Вступить в новую семью можно, только если в своей вы один.',
    toFamily: 'Открыть «Семью»',
    dataTitle: 'В вашей семье есть данные',
    dataText:
      'Счета, операции и категории вашей нынешней семьи будут удалены. Восстановить их будет нельзя.',
    dataExport: 'Сначала можно скачать архив с ними.',
    download: 'Скачать архив',
    confirm: 'Удалить мои данные и вступить',
    joined: (family: string) => `Вы в семье «${family}»`,
    registerNote: 'После регистрации вы сразу окажетесь в семье, куда вас пригласили.',
    loginNote: 'После входа вернётесь к приглашению в семью.',
    linkLost: 'Чтобы вступить в семью, откройте ссылку-приглашение ещё раз.',
    invalidOnRegister:
      'Приглашение недействительно — попросите новую ссылку. Зарегистрироваться можно и без него.',
    registerWithout: 'Зарегистрироваться без приглашения',
  },
  profile: {
    title: 'Профиль',
    data: {
      title: 'Личные данные',
      name: 'Имя',
      timezone: 'Часовой пояс',
      timezoneHint: 'По нему считается «сегодня» в операциях и отчётах',
      browserTimezone: (label: string) => `Сейчас ваш браузер в поясе ${label}.`,
      useBrowserTimezone: 'Выбрать этот пояс',
      submit: 'Сохранить',
      saved: 'Изменения сохранены',
      nameRequired: 'Введите имя',
      nameTooLong: 'Имя должно быть не длиннее 100 символов',
      nameInvalid: 'Уберите из имени служебные символы',
      timezoneInvalid: 'Выберите пояс из списка',
    },
    theme: {
      title: 'Тема',
      auto: 'Как в системе',
      light: 'Светлая',
      dark: 'Тёмная',
      hint: 'Применяется сразу и запоминается на этом устройстве.',
    },
    email: {
      title: 'E-mail',
      verified: 'Подтверждён',
      notVerified: 'Не подтверждён',
      notVerifiedHint: 'Мы отправили письмо со ссылкой. Если его нет — проверьте «Спам».',
      resend: 'Отправить письмо ещё раз',
      change: 'Изменить e-mail',
      newEmail: 'Новый e-mail',
      password: 'Пароль',
      passwordHint: 'Нужен, чтобы подтвердить, что это вы',
      submit: 'Отправить ссылку',
      cancel: 'Отмена',
      sentTitle: 'Проверьте почту',
      sent: (email: string) =>
        `Письмо отправлено на ${email}. Адрес сменится, когда вы перейдёте по ссылке — она действует 24 часа.`,
      emailRequired: 'Введите новый e-mail',
    },
    password: {
      title: 'Пароль',
      description: 'После смены на других устройствах нужно будет войти заново.',
      change: 'Изменить пароль',
      current: 'Текущий пароль',
      next: 'Новый пароль',
      submit: 'Сохранить пароль',
      cancel: 'Отмена',
      changed: 'Пароль изменён. На других устройствах нужно войти заново',
    },
    delete: {
      title: 'Удаление аккаунта',
      intro: 'Аккаунт и ваши данные удаляются безвозвратно — восстановить их будет нельзя.',
      withFamily:
        'В семье есть другие участники: общие счета и операции останутся у них. Ваши личные счета удалятся, а переводы между ними и общими счетами станут доходами и расходами общих счетов.',
      alone: 'Вы единственный участник семьи — удалятся все счета, операции и категории.',
      exportHint: 'Перед удалением можно скачать все свои данные.',
      export: 'Скачать данные',
      open: 'Удалить аккаунт…',
      soleOwner:
        'Вы единственный владелец семьи. Чтобы удалить аккаунт, сначала назначьте владельцем другого участника.',
      toFamily: 'Открыть «Семью»',
      sheetTitle: 'Удалить аккаунт навсегда',
      sheetText: 'Это действие нельзя отменить. Введите пароль, чтобы подтвердить удаление.',
      password: 'Пароль',
      submit: 'Удалить аккаунт навсегда',
      deleted: 'Аккаунт удалён. Спасибо, что пользовались приложением',
    },
  },
  timezones: {
    groupRussia: 'Россия',
    groupOther: 'Другие страны',
    nothingFound: 'Такого пояса нет. Попробуйте город по-английски или смещение: «+3»',
    // Русские названия популярных поясов; остальные показываются городом из идентификатора
    // IANA латиницей (shared/lib/timezones.ts). У переименованных поясов — оба имени:
    // Chrome знает только старые (Europe/Kiev, Asia/Calcutta), Firefox — новые.
    names: {
      'Europe/Kaliningrad': 'Калининград',
      'Europe/Moscow': 'Москва',
      'Europe/Simferopol': 'Симферополь',
      'Europe/Kirov': 'Киров',
      'Europe/Volgograd': 'Волгоград',
      'Europe/Astrakhan': 'Астрахань',
      'Europe/Saratov': 'Саратов',
      'Europe/Ulyanovsk': 'Ульяновск',
      'Europe/Samara': 'Самара',
      'Asia/Yekaterinburg': 'Екатеринбург',
      'Asia/Omsk': 'Омск',
      'Asia/Novosibirsk': 'Новосибирск',
      'Asia/Barnaul': 'Барнаул',
      'Asia/Tomsk': 'Томск',
      'Asia/Novokuznetsk': 'Новокузнецк',
      'Asia/Krasnoyarsk': 'Красноярск',
      'Asia/Irkutsk': 'Иркутск',
      'Asia/Chita': 'Чита',
      'Asia/Yakutsk': 'Якутск',
      'Asia/Khandyga': 'Хандыга',
      'Asia/Vladivostok': 'Владивосток',
      'Asia/Ust-Nera': 'Усть-Нера',
      'Asia/Magadan': 'Магадан',
      'Asia/Sakhalin': 'Южно-Сахалинск',
      'Asia/Srednekolymsk': 'Среднеколымск',
      'Asia/Kamchatka': 'Петропавловск-Камчатский',
      'Asia/Anadyr': 'Анадырь',
      'Europe/Minsk': 'Минск',
      'Europe/Kyiv': 'Киев',
      'Europe/Kiev': 'Киев',
      'Europe/Chisinau': 'Кишинёв',
      'Europe/Riga': 'Рига',
      'Europe/Vilnius': 'Вильнюс',
      'Europe/Tallinn': 'Таллин',
      'Asia/Tbilisi': 'Тбилиси',
      'Asia/Yerevan': 'Ереван',
      'Asia/Baku': 'Баку',
      'Asia/Almaty': 'Алматы',
      'Asia/Tashkent': 'Ташкент',
      'Asia/Bishkek': 'Бишкек',
      'Asia/Dushanbe': 'Душанбе',
      'Asia/Ashgabat': 'Ашхабад',
      'Europe/London': 'Лондон',
      'Europe/Lisbon': 'Лиссабон',
      'Europe/Madrid': 'Мадрид',
      'Europe/Paris': 'Париж',
      'Europe/Amsterdam': 'Амстердам',
      'Europe/Berlin': 'Берлин',
      'Europe/Rome': 'Рим',
      'Europe/Vienna': 'Вена',
      'Europe/Prague': 'Прага',
      'Europe/Warsaw': 'Варшава',
      'Europe/Budapest': 'Будапешт',
      'Europe/Belgrade': 'Белград',
      'Europe/Sofia': 'София',
      'Europe/Athens': 'Афины',
      'Europe/Helsinki': 'Хельсинки',
      'Europe/Istanbul': 'Стамбул',
      'Asia/Jerusalem': 'Иерусалим',
      'Africa/Cairo': 'Каир',
      'Asia/Dubai': 'Дубай',
      'Asia/Kolkata': 'Индия',
      'Asia/Calcutta': 'Индия',
      'Asia/Colombo': 'Коломбо',
      'Asia/Bangkok': 'Бангкок',
      'Asia/Ho_Chi_Minh': 'Хошимин',
      'Asia/Saigon': 'Хошимин',
      'Asia/Singapore': 'Сингапур',
      'Asia/Makassar': 'Бали',
      'Asia/Shanghai': 'Пекин',
      'Asia/Hong_Kong': 'Гонконг',
      'Asia/Seoul': 'Сеул',
      'Asia/Tokyo': 'Токио',
      'Australia/Sydney': 'Сидней',
      'America/Sao_Paulo': 'Сан-Паулу',
      'America/Argentina/Buenos_Aires': 'Буэнос-Айрес',
      'America/Buenos_Aires': 'Буэнос-Айрес',
      'America/New_York': 'Нью-Йорк',
      'America/Toronto': 'Торонто',
      'America/Chicago': 'Чикаго',
      'America/Denver': 'Денвер',
      'America/Los_Angeles': 'Лос-Анджелес',
      UTC: 'Всемирное время',
    },
  },
  categories: {
    title: 'Категории',
    tabsLabel: 'Вид категорий',
    kinds: { expense: 'Расходы', income: 'Доходы' },
    add: 'Добавить категорию',
    addSub: 'Добавить подкатегорию',
    rename: 'Переименовать',
    moveUp: 'Выше',
    moveDown: 'Ниже',
    moveTo: 'Переместить в…',
    archive: 'Архивировать',
    remove: 'Удалить…',
    actionsLabel: (name: string) => `Действия с категорией «${name}»`,
    treeLabel: { expense: 'Категории расходов', income: 'Категории доходов' },
    emptyTitle: {
      expense: 'Здесь будут категории расходов',
      income: 'Здесь будут категории доходов',
    },
    emptyDescription: 'По категориям видно, куда уходят и откуда приходят деньги.',
    errorTitle: 'Не удалось загрузить категории',
    archiveTitle: (count: number) => `Архив (${count})`,
    archiveHint:
      'Архивные категории не предлагаются при вводе операций, операции в них сохраняются.',
    restore: 'Вернуть',
    restoreLabel: (name: string) => `Вернуть «${name}»`,
    archived: (name: string) => `Категория «${name}» в архиве`,
    moved: (name: string) => `Категория «${name}» перемещена`,
    // Родительный падеж после «и»: «и 1 подкатегории», «и 5 подкатегорий».
    subcategoriesOf: { one: 'подкатегории', few: 'подкатегорий', many: 'подкатегорий' },
    form: {
      name: 'Название',
      createTitle: 'Новая категория',
      createSubTitle: (parent: string) => `Новая подкатегория в «${parent}»`,
      renameTitle: 'Переименовать категорию',
      createSubmit: 'Создать категорию',
      createSubSubmit: 'Создать подкатегорию',
      renameSubmit: 'Сохранить название',
      nameRequired: 'Введите название',
      nameTooLong: 'Название — не длиннее 60 символов',
      nameTaken: 'Категория с таким названием уже есть — возможно, в архиве',
      nameInvalid: 'Уберите из названия служебные символы (перенос строки, табуляцию)',
    },
    move: {
      title: (name: string) => `Переместить «${name}»`,
      label: 'Куда переместить',
      topLevel: 'Верхний уровень',
      current: 'Сейчас здесь',
      hasChildren:
        'У категории есть подкатегории (в том числе в архиве), поэтому она может быть только на верхнем уровне.',
      submit: 'Переместить',
    },
    merge: {
      title: (name: string) => `Удалить «${name}»`,
      description: (name: string, children: string | null) =>
        children
          ? `Операции из «${name}» и ${children} перейдут в выбранную категорию. «${name}» и его подкатегории будут удалены.`
          : `Операции из «${name}» перейдут в выбранную категорию. «${name}» будет удалена.`,
      irreversible: 'Это нельзя отменить.',
      target: 'Куда перенести операции',
      targetRequired: 'Выберите категорию, в которую перенести операции',
      noTargets:
        'Нет другой категории этого вида. Сначала создайте категорию, в которую перенесутся операции.',
      submit: 'Перенести и удалить',
      done: (name: string, target: string) =>
        `Категория «${name}» удалена, операции перенесены в «${target}»`,
    },
    errors: {
      nameTaken: 'Там уже есть категория с таким названием — возможно, в архиве',
      invalidParent: 'Туда переместить нельзя. Обновите страницу и попробуйте снова',
      hasChildren: 'Категорию с подкатегориями нельзя сделать подкатегорией',
      invalidTarget: 'Эта категория не подходит. Выберите другую',
    },
    dnd: {
      handle: (name: string) => `Перетащить «${name}»`,
      roleDescription: 'перетаскиваемая категория',
      instructions:
        'Чтобы переместить категорию, нажмите пробел или Enter. Стрелки вверх и вниз меняют место, вправо — сделать подкатегорией, влево — вынести на верхний уровень. Пробел или Enter — положить, Esc — отменить.',
      picked: (name: string) => `Категория «${name}» взята.`,
      position: (name: string, place: string, index: number, total: number) =>
        `«${name}»: ${place}, место ${index} из ${total}.`,
      topLevel: 'верхний уровень',
      inParent: (parent: string) => `в «${parent}»`,
      notAllowed: (name: string) => `«${name}» сюда поставить нельзя.`,
      dropped: (name: string) => `Категория «${name}» перемещена.`,
      unchanged: (name: string) => `Категория «${name}» осталась на месте.`,
      cancelled: (name: string) => `Перемещение отменено, «${name}» на прежнем месте.`,
    },
    picker: {
      frequent: 'Частые категории',
      search: 'Категория',
      nothingFound: 'Ничего не нашлось',
    },
  },
  // Экран «Операции»: лента, фильтры, итоги, строка операции (TransactionRow).
  feed: {
    // Объявления для экранного диктора (role="status").
    updated: 'Лента обновлена',
    loadedMore: (count: string) => `Загружено ещё ${count}`,
    operations: { one: 'операция', few: 'операции', many: 'операций' },
    dayTotalLabel: 'Итог дня',
    loadError: 'Не удалось загрузить операции',
    nextPageError: 'Не удалось загрузить следующие операции.',
    showMore: 'Показать ещё',
    emptyTitle: 'Здесь появятся ваши операции',
    emptyDescription: 'Расходы, доходы и переводы — по дням, с поиском и фильтрами.',
    nothingFoundTitle: 'Ничего не найдено',
    nothingFoundDescription: 'Под эти фильтры не подходит ни одна операция.',
    resetFilters: 'Сбросить фильтры',
    resetAll: 'Сбросить всё',
    // Выгрузка текущей выборки (с фильтрами) в CSV.
    exportCsv: 'Скачать CSV',
    moreActions: 'Ещё действия',
    summary: {
      title: 'Итоги',
      filteredTitle: 'Итоги по фильтрам',
      expense: 'Расходы',
      income: 'Доходы',
      difference: 'Разница',
      empty: 'Расходов и доходов нет',
      loadError: 'Не удалось загрузить итоги.',
    },
    filters: {
      title: 'Фильтры',
      label: 'Фильтры операций',
      open: 'Фильтры',
      openWithCount: (count: number) => `Фильтры (${count})`,
      apply: 'Показать операции',
      search: 'Поиск по комментарию',
      period: 'Период',
      periods: {
        all: 'Всё время',
        thisMonth: 'Этот месяц',
        lastMonth: 'Прошлый месяц',
        last12Months: '12 месяцев',
        thisYear: 'Этот год',
        custom: 'Свой период',
      },
      customLabel: 'Границы периода',
      from: 'Начало периода',
      to: 'Конец периода',
      kind: 'Вид операций',
      kinds: {
        expense: 'Расходы',
        income: 'Доходы',
        transfer: 'Переводы',
        adjustment: 'Корректировки',
      },
      accounts: 'Счета',
      categories: 'Категории',
      categoryGroups: { expense: 'Расходы', income: 'Доходы' },
      archived: (name: string) => `${name} (в архиве)`,
      nothingFound: 'Ничего не нашлось',
      clear: (field: string) => `Очистить поле «${field}»`,
      unknownCategory: 'Категория недоступна',
      activeLabel: 'Выбранные фильтры',
      remove: (label: string) => `Убрать фильтр: ${label}`,
      query: (q: string) => `«${q}»`,
      // Фильтр по автору: участники семьи по именам, себя — с пометкой.
      authors: 'Чьи операции',
      memberYou: (name: string) => `${name} (вы)`,
      otherAuthor: 'Операции участника',
    },
    row: {
      adjustment: 'Корректировка остатка',
      noCategory: 'Без категории',
      unknownAccount: 'Счёт недоступен',
      deletedAuthor: 'Удалённый участник',
      // Перевод с чужого личного счёта на общий или обратно: личный счёт скрыт,
      // вместо него — владелец (requirements, раздел 4).
      incomingFrom: (name: string) => `Пополнение: ${name}`,
      outgoingTo: (name: string) => `Снятие: ${name}`,
      actions: (title: string) => `Действия с операцией «${title}»`,
    },
    actions: {
      edit: 'Изменить',
      duplicate: 'Дублировать',
      delete: 'Удалить',
    },
    edit: {
      title: 'Изменить операцию',
      cancel: 'Отмена',
      inlineLabel: (title: string) => `Изменение операции «${title}»`,
      unsavedHint: 'Сохраните или отмените изменения',
    },
    toasts: {
      edited: 'Операция изменена',
      deleted: 'Операция удалена',
      restoreFailed: 'Не удалось вернуть операцию.',
    },
  },
  // Экран «Отчёты»: вкладки, фильтры, вывод текстом, кольцо и таблица по категориям.
  reports: {
    tabsLabel: 'Вид отчёта',
    tabs: {
      categories: 'По категориям',
      monthly: 'По месяцам',
      balance: 'Баланс',
    },
    filters: {
      label: 'Фильтры отчёта',
      title: 'Фильтры',
      open: 'Фильтры',
      openWithCount: (count: number) => `Фильтры (${count})`,
      apply: 'Показать отчёт',
    },
    kind: {
      label: 'Что показать',
      expense: 'Расходы',
      income: 'Доходы',
    },
    // Вывод текстом: «В ноябре потрачено 84 300 ₽», ниже — сравнение с прошлым периодом.
    headline: {
      inMonth: (month: string) => `В ${month}`,
      inYear: (year: number) => `В ${year} году`,
      inRange: (period: string) => `За ${period}`,
      last12Months: 'За 12 месяцев',
      withYear: (month: string, year: number) => `${month} ${year} года`,
      year: (year: number) => `${year} год`,
      spent: 'потрачено',
      received: 'получено',
      more: (percent: string, than: string) => `На ${percent} больше, чем ${than}`,
      less: (percent: string, than: string) => `На ${percent} меньше, чем ${than}`,
      same: (than: string) => `Почти столько же, сколько ${than}`,
      thanMonth: (month: string) => `в ${month}`,
      thanRange: (period: string) => `за ${period}`,
    },
    // Валюты без единого курса ЦБ: их операции в отчёт не входят (docs/api.md, «Пересчёт валют»).
    missingRates: (codes: readonly string[]) =>
      codes.length === 1
        ? `Операции в ${codes[0]} сюда не вошли: для этой валюты нет курса ЦБ.`
        : `Операции в ${codes.join(', ')} сюда не вошли: для этих валют нет курса ЦБ.`,
    empty: {
      expense: 'Расходов за этот период нет',
      income: 'Доходов за этот период нет',
      description: 'Выберите другой период или внесите операцию — отчёт соберётся сам.',
      filteredDescription: 'С выбранными счетами или участником операций нет.',
      resetFilters: 'Сбросить фильтры',
    },
    loadError: 'Не удалось загрузить отчёт',
    tooLong: {
      title: 'Слишком длинный период',
      description: 'Отчёт строится за период короче 10 лет. Выберите период покороче.',
    },
    chart: {
      // Подсказка под кольцом при касании: первое касание показывает сумму, второе — ленту.
      tapAgain: 'Коснитесь ещё раз, чтобы открыть операции',
    },
    table: {
      caption: (kind: string, period: string) => `${kind} по категориям, ${period}`,
      category: 'Категория',
      amount: 'Сумма и доля',
      total: 'Всего',
      other: 'Прочее',
      own: 'Без подкатегории',
      expand: (name: string) => `Подкатегории «${name}»`,
      lessThanOnePercent: '< 1 %',
      // Длинная таблица (10 лет по месяцам) свёрнута до последних значений.
      showAll: (count: number) => `Показать все значения (${count})`,
      showLess: 'Свернуть',
    },
    // Вкладка «По месяцам»: «За 12 месяцев доходы больше расходов на 120 000 ₽».
    monthly: {
      incomeMore: 'доходы больше расходов на',
      expenseMore: 'расходы больше доходов на',
      equal: 'доходы и расходы равны',
      averageLead: 'Средний расход —',
      // Средний — только по полным (завершённым) месяцам: см. averageExpense.
      // «в месяц, по 9 полным месяцам»: число вставляет formatCount.
      averageTail: (months: string) => `в месяц, по ${months}`,
      fullMonths: { one: 'полному месяцу', few: 'полным месяцам', many: 'полным месяцам' },
      series: {
        income: 'Доходы',
        expense: 'Расходы',
        difference: 'Разница',
      },
      tapAgain: 'Коснитесь столбца ещё раз, чтобы открыть операции',
      empty: 'Доходов и расходов за этот период нет',
      table: {
        caption: (period: string) => `Доходы и расходы по месяцам, ${period}`,
        month: 'Месяц',
        total: 'Итого',
        // Дополнение к сумме-ссылке для диктора: «150 000 ₽ — доходы, ноябрь 2026».
        linkContext: (kind: string, month: string) => ` — ${kind}, ${month}`,
      },
    },
    // Вкладка «Баланс»: «На 30 ноября — 512 300 ₽», ниже — изменение за период.
    balance: {
      // Неразрывный пробел перед тире: тире не уходит в начало строки.
      headline: (date: string) => `На ${date} —`,
      grew: (date: string) => `С ${date} баланс вырос на`,
      fell: (date: string) => `С ${date} баланс уменьшился на`,
      same: (date: string) => `С ${date} баланс не изменился`,
      week: (range: string) => `Неделя ${range}`,
      // Счёт в валюте без единого курса ЦБ в баланс не входит (docs/api.md, «Пересчёт валют»).
      missingRates: (codes: readonly string[]) =>
        codes.length === 1
          ? `Счета в ${codes[0]} сюда не вошли: для этой валюты нет курса ЦБ.`
          : `Счета в ${codes.join(', ')} сюда не вошли: для этих валют нет курса ЦБ.`,
      series: 'Баланс',
      table: {
        caption: (period: string) => `Общий баланс, ${period}`,
        date: 'Дата',
        balance: 'Остаток',
      },
      noAccounts: {
        title: 'Счетов пока нет',
        description:
          'Баланс складывается из остатков на счетах. Создайте счёт — и здесь будет видно, как меняются ваши деньги.',
      },
      future: {
        title: 'Этот период ещё не наступил',
        description: 'Баланс считается по прошедшим дням. Выберите период, который уже начался.',
      },
      noneInTotal: {
        title: 'Ни один счёт не входит в общий баланс',
        description:
          'Выберите счета в фильтрах или включите «Учитывать в общем балансе» в настройках счёта.',
        action: 'Открыть счета',
      },
    },
  },
  legal: {
    draftNotice: 'Это черновик: окончательный текст документа появится до запуска сервиса.',
    back: 'Вернуться в приложение',
    privacy: {
      title: 'Политика обработки персональных данных',
      paragraphs: [
        'Здесь будет описано, какие персональные данные мы собираем (имя, адрес электронной почты, данные о ваших финансовых операциях), зачем и как долго храним их.',
        'Данные хранятся на серверах в России и не передаются третьим лицам, кроме случаев, предусмотренных законом.',
        'Вы сможете в любой момент выгрузить свои данные или удалить аккаунт.',
      ],
    },
    terms: {
      title: 'Пользовательское соглашение',
      paragraphs: [
        'Здесь будут условия использования сервиса «Домашняя бухгалтерия»: права и обязанности сторон, порядок регистрации и удаления аккаунта.',
        'Сервис помогает вести учёт личных и семейных финансов и не является банком или платёжной системой.',
      ],
    },
  },
  lazyRoute: {
    errorTitle: 'Не удалось загрузить экран',
    errorDescription:
      'Возможно, пропала связь или вышла новая версия приложения. Обновите страницу.',
    reload: 'Обновить страницу',
  },
  errors: {
    network: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
    invalidCredentials: 'Неверный e-mail или пароль.',
    tooManyRequests: (wait: string) => `Слишком много попыток. Попробуйте через ${wait}.`,
    tooManyRequestsLater: 'Слишком много попыток. Попробуйте немного позже.',
    minutes: { one: 'минуту', few: 'минуты', many: 'минут' },
    sessionExpired: 'Сеанс завершён. Войдите снова.',
    forbiddenOrigin:
      'Запрос отклонён из соображений безопасности. Обновите страницу и попробуйте снова.',
    validation: 'Проверьте данные в форме.',
    notFound: 'Не нашли то, что вы искали. Возможно, это уже удалено.',
    accountHasTransactions:
      'На счёте есть операции, поэтому его нельзя удалить — только архивировать.',
    accountArchived: 'Счёт в архиве. Верните его из архива, чтобы исправить остаток.',
    transactionReadonly:
      'Эту операцию может изменить только владелец личного счёта, который в ней участвует.',
    adjustmentReadonly: 'Корректировку остатка нельзя изменить — только удалить.',
    ownerMustTransfer:
      'Вы единственный владелец семьи. Сначала назначьте владельцем другого участника.',
    // Семья и приглашения (docs/api.md → «Семья»).
    lastOwner:
      'В семье должен остаться хотя бы один владелец. Сначала сделайте владельцем другого участника.',
    notOwner: 'Это может сделать только владелец семьи.',
    cannotRemoveSelf: 'Себя исключить нельзя — чтобы уйти, выйдите из семьи.',
    soleMember: 'Вы единственный участник семьи — выходить некуда.',
    emailNotVerified:
      'Сначала подтвердите e-mail — письмо со ссылкой мы отправили при регистрации.',
    tooManyInvites: 'Действующих приглашений уже 20. Отзовите ненужные и попробуйте снова.',
    alreadyMember: 'Вы уже в этой семье.',
    notSoleMember: 'Сначала выйдите из своей семьи: в ней есть другие участники.',
    familyHasData: 'В вашей семье есть счета и операции — подтвердите их удаление.',
    // Защита от перегрузки (docs/api.md → «Ошибки»).
    limitReached:
      'В семье уже предельное число счетов (500) или категорий (1000), включая архивные. Удалите ненужные счета или объедините категории.',
    balanceOutOfRange:
      'Остаток счёта стал бы слишком большим — такие суммы не поддерживаются. Проверьте суммы операций и начальный остаток.',
    requestTooLarge: 'Слишком много данных в одном запросе. Сократите текст и попробуйте снова.',
    serverBusy: 'Сервер сейчас перегружен. Подождите несколько секунд и попробуйте снова.',
    reorderFailed: 'Не удалось сохранить порядок счетов.',
    server: 'На сервере что-то пошло не так. Попробуйте ещё раз через пару минут.',
    generic: 'Не получилось. Обновите страницу и попробуйте снова.',
    retry: 'Повторить',
    field: {
      required: 'Заполните это поле',
      tooLong: 'Слишком длинное значение',
      tooShort: 'Слишком короткое значение',
      invalidFormat: 'Проверьте формат',
      invalid: 'Проверьте значение',
      // Операции (docs/api.md → «Операции»).
      invalidAccount: 'Этот счёт недоступен — возможно, его архивировали. Выберите другой',
      sameAccount: 'Счета «Откуда» и «Куда» должны различаться',
      invalidCategory: 'Эта категория недоступна — возможно, её архивировали. Выберите другую',
      notAllowed: 'Это поле не подходит для такого вида операции',
      toAmountMismatch: 'У счетов одна валюта — суммы списания и зачисления должны совпадать',
      // Профиль (docs/api.md → «Профиль»).
      invalidPassword: 'Неверный пароль',
      sameEmail: 'Это ваш текущий адрес',
      emailTaken: 'Этот адрес уже занят другим аккаунтом',
      // Адрес с не латинскими буквами: письма без SMTPUTF8 на него не уйдут (docs/api.md → «Письма»).
      // Частая причина — одна буква, набранная в русской раскладке.
      emailUnsupported:
        'Адреса с русскими и другими не латинскими буквами пока не поддерживаются — проверьте раскладку или укажите другой адрес',
      invalidToken: 'Ссылка недействительна или устарела',
    },
  },
  apiStatus: {
    label: 'Статус API',
    checking: 'API: проверка…',
    ok: 'API: работает',
    unavailable: 'API недоступен',
    // Второй бейдж — проверка связки «контракт → клиент orval → API → Postgres».
    currenciesChecking: 'Валюты: загрузка…',
    currenciesError: 'Валюты: ошибка',
    currencies: { one: 'валюта', few: 'валюты', many: 'валют' },
  },
} as const

/** Тип словаря без литеральных значений: другой язык обязан иметь те же ключи. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => R
    : { readonly [K in keyof T]: Widen<T[K]> }

export type Messages = Widen<typeof ru>

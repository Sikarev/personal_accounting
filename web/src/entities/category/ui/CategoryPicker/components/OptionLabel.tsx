import { CATEGORY_PATH_SEPARATOR, type CategoryOption } from '../../../model/categoryTree'
import classes from '../CategoryPicker.module.css'

/** У подкатегории имя родителя приглушено: глаз сразу находит само название. */
export function OptionLabel({ option }: { option: CategoryOption | undefined }) {
  if (!option) return null
  return (
    <span className={classes.optionText}>
      {option.parentName !== null && (
        <span className={classes.parent}>
          {option.parentName}
          {CATEGORY_PATH_SEPARATOR}
        </span>
      )}
      {option.name}
    </span>
  )
}

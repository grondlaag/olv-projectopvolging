import { customFieldTypes, type CustomFieldType } from "../../domain"
import { fieldTypeLabels } from "../../application/services/customization-service"
import "./field-types.css"

export function FieldTypes({
  value,
  onChange,
  disabled = false,
}: {
  value: CustomFieldType
  onChange: (type: CustomFieldType) => void
  disabled?: boolean
}) {
  return (
    <span className="field-types" role="group" aria-label="Veldtype">
      {customFieldTypes.map((type) => (
        <button
          type="button"
          disabled={disabled}
          key={type}
          aria-pressed={type === value}
          onClick={() => onChange(type)}
        >
          {fieldTypeLabels[type]}
        </button>
      ))}
    </span>
  )
}

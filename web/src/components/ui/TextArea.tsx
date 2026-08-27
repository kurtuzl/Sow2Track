import { useId, type TextareaHTMLAttributes } from 'react'

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
}

export function TextArea({ label, className = '', id, ...props }: TextAreaProps) {
  const generatedId = useId()
  const areaId = id ?? generatedId

  return (
    <div className={className}>
      <label
        htmlFor={areaId}
        className="mb-1.5 block text-sm font-medium text-neutral-700"
      >
        {label}
      </label>
      <textarea
        id={areaId}
        className="block w-full resize-none rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-900 transition placeholder:text-neutral-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500"
        {...props}
      />
    </div>
  )
}

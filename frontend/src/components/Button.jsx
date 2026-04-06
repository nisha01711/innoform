function Button({
  children,
  type = 'button',
  variant = 'primary',
  className = '',
  ...rest
}) {
  const baseClass =
    'w-full rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70'

  const variantClass =
    variant === 'secondary'
      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus:ring-slate-300'
      : 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white shadow-md shadow-teal-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-teal-300/50 focus:ring-teal-300'

  return (
    <button type={type} className={`${baseClass} ${variantClass} ${className}`} {...rest}>
      {children}
    </button>
  )
}

export default Button
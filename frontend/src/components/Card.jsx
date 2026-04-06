function Card({ children, className = '' }) {
  return <div className={`glass-card transition duration-300 hover:shadow-xl ${className}`}>{children}</div>
}

export default Card
export default function Icon({ name, className = '', fill = false, size }) {
  const opsz = size || 24;

  return (
    <span
      className={`material-symbols-outlined shrink-0 ${className}`}
      style={{
        fontSize: opsz,
        fontVariationSettings: `'FILL' ${fill ? 1 : 0}, 'wght' 300, 'GRAD' 0, 'opsz' ${opsz}`,
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

import { cn } from "@/lib/cn";

/**
 * Corte de un roll dibujado en SVG. Es el PLACEHOLDER que se muestra
 * solo mientras el plato no tenga fotografía cargada en la biblioteca.
 * Determinista: la misma semilla produce siempre el mismo dibujo.
 */

const fillings = [
  ["#f08a5d", "#8fbf6a"],
  ["#f2c14e", "#e8573f"],
  ["#9cc97a", "#f3efe4"],
  ["#e8573f", "#4f8a3a"],
  ["#d9893f", "#f3efe4"],
];

function hash(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}

export function RollIllustration({ seed, className, title }: { seed: string; className?: string; title?: string }) {
  const h = hash(seed);
  const [a, b] = fillings[h % fillings.length];
  const rotation = h % 360;
  const grains = Array.from({ length: 22 }, (_, i) => {
    const angle = ((i * 360) / 22 + (h % 17)) * (Math.PI / 180);
    const r = 33 + ((h >> i % 16) & 3) * 1.6;
    return { x: 60 + Math.cos(angle) * r, y: 60 + Math.sin(angle) * r, rot: (i * 47 + h) % 180 };
  });

  return (
    <svg
      viewBox="0 0 120 120"
      className={cn("h-full w-full", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <circle cx="60" cy="60" r="52" fill="#050606" stroke="#26282b" strokeWidth="1" />
      <circle cx="60" cy="60" r="46" fill="#f6f3ea" />
      {grains.map((g, i) => (
        <ellipse key={i} cx={g.x} cy={g.y} rx="2.6" ry="1.2" fill="#e3ded0" transform={`rotate(${g.rot} ${g.x} ${g.y})`} />
      ))}
      <g transform={`rotate(${rotation} 60 60)`}>
        <path d="M60 60 m-22 0 a22 22 0 0 1 44 0 z" fill={a} />
        <path d="M60 60 m-20 2 a20 18 0 0 0 40 0 z" fill={b} />
      </g>
    </svg>
  );
}

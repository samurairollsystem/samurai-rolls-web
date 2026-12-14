import { cn } from "@/lib/cn";

/**
 * Ilustración de corte transversal de un roll.
 * Ocupa el lugar de la fotografía mientras no haya imágenes reales:
 * es determinista (misma semilla → mismo dibujo), así cada plato
 * conserva su "cara" en todas las pantallas.
 */

const fillings = [
  ["#f29a76", "#9cc27a"], // salmón + pepino
  ["#f4c95d", "#e86f5a"], // tamago + atún
  ["#a9d18e", "#f6f1e6"], // aguacate + queso crema
  ["#e86f5a", "#4f7a3a"], // atún + cebollín
  ["#d98c4a", "#f6f1e6"], // tempura + queso crema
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
  // Granos de arroz: posiciones pseudoaleatorias en el anillo
  const grains = Array.from({ length: 22 }, (_, i) => {
    const angle = ((i * 360) / 22 + (h % 17)) * (Math.PI / 180);
    const r = 33 + ((h >> (i % 16)) & 3) * 1.6;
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
      {/* Nori */}
      <circle cx="60" cy="60" r="52" fill="var(--color-ink)" />
      {/* Arroz */}
      <circle cx="60" cy="60" r="46" fill="#fbfaf6" />
      {grains.map((g, i) => (
        <ellipse key={i} cx={g.x} cy={g.y} rx="2.6" ry="1.2" fill="#e9e6dc" transform={`rotate(${g.rot} ${g.x} ${g.y})`} />
      ))}
      {/* Relleno */}
      <g transform={`rotate(${rotation} 60 60)`}>
        <path d="M60 60 m-22 0 a22 22 0 0 1 44 0 z" fill={a} />
        <path d="M60 60 m-20 2 a20 18 0 0 0 40 0 z" fill={b} />
        <rect x="52" y="44" width="16" height="10" rx="3" fill="var(--color-accent)" opacity="0.85" />
      </g>
    </svg>
  );
}

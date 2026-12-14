import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { RollIllustration } from "@/components/store/roll-illustration";

export default function NotFound() {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-6 py-24 text-center">
      <div className="size-28 opacity-80">
        <RollIllustration seed="not-found" />
      </div>
      <h1 className="font-display text-4xl font-medium text-ink">Esta página no está en el menú</h1>
      <p className="max-w-[44ch] text-ink-soft">La dirección no existe o el plato ya no está disponible.</p>
      <ButtonLink href="/menu">Ver el menú</ButtonLink>
    </Container>
  );
}

import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { PendingFeature } from "@/components/ui/pending-feature";

export const metadata: Metadata = { title: "Carrito" };

export default function CartPage() {
  return (
    <Container>
      <PageHeader title="Tu carrito" />
      <PendingFeature
        title="Tu carrito está vacío"
        action={<ButtonLink href="/menu">Ver el menú</ButtonLink>}
      >
        <p>
          El carrito se habilita en la siguiente fase del proyecto. Aquí verás tus platos, podrás elegir moneda (USD o Bs.) y
          continuar al pago.
        </p>
      </PendingFeature>
    </Container>
  );
}

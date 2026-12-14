import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { PendingFeature } from "@/components/ui/pending-feature";

export const metadata: Metadata = { title: "Finalizar pedido", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <Container>
      <PageHeader title="Finalizar pedido" />
      <PendingFeature title="Primero agrega platos a tu carrito" action={<ButtonLink href="/carrito">Ir al carrito</ButtonLink>}>
        <p>
          En esta pantalla elegirás delivery o retiro, la moneda y el método de pago (Pago Móvil, transferencia o Binance). Al
          terminar recibirás los datos para pagar y un botón para enviar el comprobante por WhatsApp. El pedido pasa a cocina solo
          después de verificar el pago.
        </p>
      </PendingFeature>
    </Container>
  );
}

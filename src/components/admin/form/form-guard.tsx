"use client";

import { useRouter } from "next/navigation";
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { FormState } from "./fields";

/*
 * Protección de cambios sin guardar en el panel.
 *
 *  UnsavedChangesProvider (layout del panel)
 *    · sabe qué formularios tienen cambios pendientes;
 *    · intercepta los clics en enlaces internos y el cierre/recarga de la
 *      pestaña, y pregunta antes de salir.
 *  FormResetBoundary
 *    · «Cancelar» vuelve el formulario a sus valores guardados (remonta).
 *  GuardedForm
 *    · <form> que detecta cambios comparando su contenido con el guardado
 *      (incluye campos ocultos de los selectores de imágenes).
 */

export const LEAVE_TITLE = "Tienes cambios sin guardar. ¿Deseas salir sin guardar la información?";

// --- Registro global --------------------------------------------------------

type Registry = {
  setDirty: (id: string, dirty: boolean) => void;
  /** Pide confirmación si hay cambios; si no, ejecuta `proceed` al instante. */
  confirmLeave: (proceed: () => void) => void;
  /** Marca todo como guardado (p. ej. tras decidir salir). */
  clearAll: () => void;
};

const RegistryContext = createContext<Registry | null>(null);

function isInternalNavigation(a: HTMLAnchorElement, e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  if (a.target && a.target !== "_self") return null;
  if (a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  // Solo cambia el ancla (#…) en la misma página: no es salir
  if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return null;
  return url.pathname + url.search + url.hash;
}

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const dirtyIds = useRef(new Set<string>());
  const [pending, setPending] = useState<null | (() => void)>(null);

  const hasDirty = () => dirtyIds.current.size > 0;

  const registry = useMemo<Registry>(
    () => ({
      setDirty: (id, dirty) => {
        if (dirty) dirtyIds.current.add(id);
        else dirtyIds.current.delete(id);
      },
      confirmLeave: (proceed) => {
        if (!hasDirty()) proceed();
        else setPending(() => proceed);
      },
      clearAll: () => dirtyIds.current.clear(),
    }),
    [],
  );

  useEffect(() => {
    // Clic en un enlace interno con cambios pendientes: se detiene ANTES de
    // que lo procese <Link> (fase de captura en document) y se pregunta.
    const onClick = (e: MouseEvent) => {
      if (!hasDirty()) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      const href = isInternalNavigation(a, e);
      if (!href) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(() => () => router.push(href));
    };
    // Cerrar o recargar la pestaña: aviso nativo del navegador
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasDirty()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [router]);

  return (
    <RegistryContext.Provider value={registry}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title={LEAVE_TITLE}
        message="Lo que no hayas guardado se perderá."
        cancelLabel="Seguir editando"
        confirmLabel="Salir sin guardar"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const go = pending;
          registry.clearAll();
          setPending(null);
          go?.();
        }}
      />
    </RegistryContext.Provider>
  );
}

// --- Reinicio («Cancelar») --------------------------------------------------

const ResetContext = createContext<(() => void) | null>(null);

/** Envuelve un formulario para que «Cancelar» lo devuelva a sus valores guardados. */
export function FormResetBoundary({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  const reset = useCallback(() => setGeneration((g) => g + 1), []);
  return (
    <ResetContext.Provider value={reset}>
      <Fragment key={generation}>{children}</Fragment>
    </ResetContext.Provider>
  );
}

// --- Formulario protegido ---------------------------------------------------

type GuardValue = {
  dirty: boolean;
  /** Pregunta si hay cambios y, si se confirma, descarta (vuelve a lo guardado) y llama a `after`. */
  discard: (after?: () => void) => void;
  backHref?: string;
  backLabel?: string;
};

const GuardContext = createContext<GuardValue | null>(null);

/** Estado del formulario protegido más cercano (o null fuera de uno). */
export function useFormGuard(): GuardValue | null {
  return useContext(GuardContext);
}

function snapshot(form: HTMLFormElement): string {
  const pairs: [string, string][] = [];
  new FormData(form).forEach((value, key) => {
    if (typeof value === "string") pairs.push([key, value]);
    else if (value.size > 0) pairs.push([key, `file:${value.name}:${value.size}`]);
  });
  return JSON.stringify(pairs);
}

/**
 * <form> con detección de cambios. `state` es el resultado de la Server
 * Action: cuando trae `ok`, lo actual pasa a ser «lo guardado».
 */
export function GuardedForm({
  state,
  backHref,
  backLabel,
  children,
  onSubmit,
  action,
  ...props
}: Omit<ComponentProps<"form">, "action"> & { action: (formData: FormData) => void; state: FormState; backHref?: string; backLabel?: string }) {
  const [, startTransition] = useTransition();
  const id = useId();
  const registry = useContext(RegistryContext);
  const reset = useContext(ResetContext);
  const formRef = useRef<HTMLFormElement>(null);
  const baseline = useRef<string | null>(null);
  const submitting = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState<null | (() => void)>(null);

  const publish = useCallback(
    (value: boolean) => {
      setDirty(value);
      registry?.setDirty(id, value);
    },
    [id, registry],
  );

  // Compara el contenido actual con lo guardado (en el siguiente frame,
  // para que React termine de actualizar campos controlados u ocultos).
  const recheck = useCallback(() => {
    requestAnimationFrame(() => {
      const form = formRef.current;
      if (!form || baseline.current === null || submitting.current) return;
      publish(snapshot(form) !== baseline.current);
    });
  }, [publish]);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    // Línea base tras el primer pintado (los selectores de imagen ya pusieron sus valores)
    const raf = requestAnimationFrame(() => {
      baseline.current = snapshot(form);
    });
    const observer = new MutationObserver(recheck);
    observer.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ["value", "checked", "name"] });
    form.addEventListener("input", recheck);
    form.addEventListener("change", recheck);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      form.removeEventListener("input", recheck);
      form.removeEventListener("change", recheck);
      registry?.setDirty(id, false);
    };
  }, [id, recheck, registry]);

  // Resultado del guardado: con éxito, lo actual es lo guardado; con error, sigue sucio.
  useEffect(() => {
    submitting.current = false;
    const form = formRef.current;
    if (state.ok && form) {
      baseline.current = snapshot(form);
      publish(false);
    } else {
      recheck();
    }
  }, [state, publish, recheck]);

  const guard = useMemo<GuardValue>(
    () => ({
      dirty,
      backHref,
      backLabel,
      discard: (after) => {
        const doDiscard = () => {
          publish(false);
          reset?.();
          if (!reset) formRef.current?.reset();
          after?.();
        };
        if (!dirty) {
          after?.();
          return;
        }
        setConfirmDiscard(() => doDiscard);
      },
    }),
    [dirty, backHref, backLabel, publish, reset],
  );

  return (
    <GuardContext.Provider value={guard}>
      <form
        ref={formRef}
        {...props}
        onSubmit={(e) => {
          onSubmit?.(e);
          if (e.defaultPrevented) return;
          // Se envía a mano (no con <form action>) porque React 19 vacía los
          // campos al terminar cada envío, incluso si el servidor devuelve un
          // error de validación: así quien edita no pierde lo que escribió.
          e.preventDefault();
          const formData = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          // Al guardar no se pregunta: el envío no es «salir sin guardar»
          submitting.current = true;
          registry?.setDirty(id, false);
          startTransition(() => action(formData));
        }}
      >
        {children}
      </form>
      <ConfirmDialog
        open={confirmDiscard !== null}
        title="¿Descartar los cambios sin guardar?"
        message="El formulario volverá a los últimos datos guardados."
        cancelLabel="Seguir editando"
        confirmLabel="Descartar cambios"
        onCancel={() => setConfirmDiscard(null)}
        onConfirm={() => {
          const go = confirmDiscard;
          setConfirmDiscard(null);
          go?.();
        }}
      />
    </GuardContext.Provider>
  );
}

/**
 * «Cancelar» de los editores en línea (promociones, banners, zonas…):
 * si hay cambios pregunta antes de descartarlos; luego cierra el editor.
 */
export function GuardedCancelButton({ onDone, children = "Cancelar" }: { onDone: () => void; children?: ReactNode }) {
  const guard = useFormGuard();
  return (
    <button
      type="button"
      onClick={() => (guard ? guard.discard(onDone) : onDone())}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-bold text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
    >
      {children}
    </button>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de privacidad · Privacy Policy · Cerno",
  description: "Cómo trata Cerno tus datos locales y tu cuenta opcional en la nube.",
};

export default function PrivacyPage() {
  return (
    <main
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "48px 24px 80px",
        fontFamily: "Georgia, 'Times New Roman', serif",
        color: "#1b1917",
        background: "#faf8f4",
        minHeight: "100vh",
        lineHeight: 1.65,
      }}
    >
      <p style={{ margin: "0 0 24px", fontSize: 14 }}>
        <Link href="/" style={{ color: "#8c2d25", textDecoration: "none" }}>
          ← Volver a Cerno / Back to Cerno
        </Link>
      </p>

      <h1 style={{ fontSize: 34, fontWeight: 400, margin: "0 0 8px", letterSpacing: "-0.01em" }}>
        Política de privacidad
      </h1>
      <p style={{ color: "#6b655c", fontSize: 14, margin: "0 0 32px" }}>
        Última actualización: diciembre de 2026 · English summary below
      </p>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>1. Qué hace Cerno en tu navegador</h2>
        <p style={{ margin: 0 }}>
          El análisis de partidas (Stockfish 19 y Maia-3) se ejecuta íntegramente en tu navegador.
          Las cachés del motor se guardan solo en tu dispositivo (IndexedDB) y nunca se suben a ningún servidor.
          Puedes usar Cerno sin crear cuenta.
        </p>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>2. Cuenta opcional en la nube (Google + Supabase)</h2>
        <p style={{ margin: "0 0 10px" }}>
          Si decides iniciar sesión con Google, Cerno utiliza <strong>Supabase</strong> (región Unión Europea)
          únicamente para autenticarte y sincronizar entre tus dispositivos:
        </p>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li>Tu dirección de correo electrónico (usada solo para identificar tu cuenta).</li>
          <li>Tus preferencias de interfaz y usuarios habituales de Chess.com o Lichess.</li>
          <li>Tu progreso en los ejercicios del estudio y del cuaderno.</li>
          <li>Tu último estudio activo (comprimido) y hasta 30 resúmenes históricos de tus análisis.</li>
        </ul>
        <p style={{ margin: "10px 0 0" }}>
          No vendemos datos, no mostramos publicidad ni compartimos tu cuenta con terceros. Cada usuario solo puede
          acceder a sus propios datos (aislamiento estricto mediante Row Level Security en el servidor).
        </p>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>3. Analítica sin cookies</h2>
        <p style={{ margin: 0 }}>
          Cerno usa analítica agregada sin cookies (PostHog en la Unión Europea y Vercel Analytics) para medir
          estabilidad y rendimiento técnico. No asociamos tu identidad ni tu correo a eventos de analítica.
        </p>
      </section>

      <section style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>4. Borrado de cuenta y derechos</h2>
        <p style={{ margin: 0 }}>
          Puedes cerrar sesión, limpiar los datos de tu navegador o <strong>borrar permanentemente tu cuenta
          y todos tus datos en la nube</strong> en cualquier momento desde <em>Tu perfil → Borrar cuenta</em>.
          El borrado elimina tu cuenta de autenticación, tus preferencias, tu progreso, tu historial y tu estudio guardado.
        </p>
      </section>

      <hr style={{ border: 0, borderTop: "1px solid #dcd6ca", margin: "36px 0" }} />

      <h1 style={{ fontSize: 28, fontWeight: 400, margin: "0 0 12px" }}>Privacy Policy (English)</h1>
      <p style={{ margin: "0 0 12px" }}>
        Cerno runs Stockfish 19 and Maia-3 entirely in your browser. Engine caches remain strictly on your device and
        are never uploaded. Creating an account is optional.
      </p>
      <p style={{ margin: "0 0 12px" }}>
        If you sign in with Google, Cerno uses Supabase (EU region) solely to store and sync your email address,
        interface preferences, default Chess.com/Lichess usernames, exercise/workbook progress, your latest compressed
        study, and up to 30 lightweight analysis summaries. We do not sell data, run ads, or share your personal data
        with third parties. Access is strictly isolated per user via server-side Row Level Security.
      </p>
      <p style={{ margin: 0 }}>
        Cookieless aggregate analytics (EU PostHog and Vercel Analytics) are used only for product reliability and are
        never linked to your account identity. You can permanently delete your account and all synced cloud data at any
        time from <em>Your profile → Delete account</em>.
      </p>
    </main>
  );
}

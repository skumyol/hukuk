import Link from "next/link";
import { loginWithEmailPassword } from "../auth-actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            H
          </span>
          <div>
            <strong>HukukAI</strong>
            <span>Dava operasyon masası</span>
          </div>
        </div>

        <div>
          <h1>Oturum aç</h1>
          <p>E-posta adresiniz ve şifrenizle giriş yapın.</p>
        </div>

        {params.error ? (
          <div className="login-error" role="alert">
            {params.error}
          </div>
        ) : null}

        <form action={loginWithEmailPassword} className="login-form">
          <input name="next" type="hidden" value={params.next ?? "/"} />
          <label>
            <span>E-posta</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="ornek@avukatlik.com"
            />
          </label>
          <label>
            <span>Şifre</span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
            />
          </label>
          <button className="primary-button" type="submit">
            Giriş yap
          </button>
        </form>

        <p className="secondary-link">
          Hesabınız yok mu?{" "}
          <Link href="/kayit" style={{ color: "inherit", textDecoration: "underline" }}>
            Kayıt olun
          </Link>
        </p>
      </section>
    </main>
  );
}

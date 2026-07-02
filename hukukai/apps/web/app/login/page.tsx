import Link from "next/link";
import { loginWithKratosSession } from "../auth-session";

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
          <p>
            Ory Kratos oturum tokenını girin. Web uygulaması tokenı API üzerinden tenant-scoped JWT
            oturumuna çevirir.
          </p>
        </div>

        {params.error ? (
          <div className="login-error" role="alert">
            {params.error}
          </div>
        ) : null}

        <form action={loginWithKratosSession} className="login-form">
          <input name="next" type="hidden" value={params.next ?? "/"} />
          <label>
            <span>Kratos session token</span>
            <textarea name="kratosSessionToken" rows={5} required />
          </label>
          <button className="primary-button" type="submit">
            Giriş yap
          </button>
        </form>

        <Link className="secondary-link" href="/">
          Dashboard'a dön
        </Link>
      </section>
    </main>
  );
}

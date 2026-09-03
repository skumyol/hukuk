import Link from "next/link";
import { registerWithEmailPassword } from "../auth-actions";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; email?: string; auto?: string }>;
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
          <h1>Kayıt ol</h1>
          <p>Yeni bir hesap oluşturun ve hemen kullanmaya başlayın.</p>
        </div>

        {params.error ? (
          <div className="login-error" role="alert">
            {params.error}
          </div>
        ) : null}

        <form action={registerWithEmailPassword} className="login-form">
          <label>
            <span>Ad Soyad</span>
            <input
              name="displayName"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              placeholder="Av. Ahmet Yılmaz"
            />
          </label>
          <label>
            <span>E-posta</span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={params.email ?? ""}
              placeholder="ornek@avukatlik.com"
            />
          </label>
          <label>
            <span>Şifre</span>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="En az 8 karakter"
            />
          </label>
          <button className="primary-button" type="submit">
            Kayıt ol
          </button>
        </form>

        <p className="secondary-link">
          Zaten hesabınız var mı?{" "}
          <Link href="/login" style={{ color: "inherit", textDecoration: "underline" }}>
            Giriş yapın
          </Link>
        </p>
      </section>
    </main>
  );
}

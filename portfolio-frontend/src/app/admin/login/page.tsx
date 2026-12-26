import type { Metadata } from "next";

import LogoMark from "@/components/ui/LogoMark";
import AdminForm from "@/components/admin/AdminForm";
import { TextField } from "@/components/admin/Field";
import { logIn } from "@/lib/admin/actions/session";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className={styles.login}>
      <div className={styles.panel}>
        <span className={styles.badge}>
          <LogoMark />
        </span>
        <h1>Dashboard</h1>
        <p className={styles.text}>Only for the owner of this site.</p>
        <AdminForm action={logIn} submit="Log in" pending="Logging in…" asksBeforeLeaving={false}>
          <TextField
            name="username"
            label="Username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <TextField name="password" label="Password" type="password" autoComplete="current-password" required />
        </AdminForm>
      </div>
      {/* A whole new page, because the story may do more than the policy of the dashboard allows. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={styles.back}>
        Back to the site
      </a>
    </main>
  );
}

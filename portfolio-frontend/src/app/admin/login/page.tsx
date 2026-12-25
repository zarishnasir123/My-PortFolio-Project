import type { Metadata } from "next";

import LogoMark from "@/components/ui/LogoMark";
import AdminForm from "@/components/admin/AdminForm";
import { TextField } from "@/components/admin/Field";
import SmartLink from "@/components/ui/SmartLink";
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
        <AdminForm action={logIn} submit="Log in" pending="Logging in…">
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
      <SmartLink href="/" className={styles.back}>
        Back to the site
      </SmartLink>
    </main>
  );
}

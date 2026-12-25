import type { Skill } from "@/types/api";

import styles from "./SkillList.module.css";

/** The skills of one group. */
export default function SkillList({ skills }: { skills: Skill[] }) {
  return (
    <ul className={styles.skills}>
      {skills.map(({ id, name }) => (
        <li key={id}>{name}</li>
      ))}
    </ul>
  );
}

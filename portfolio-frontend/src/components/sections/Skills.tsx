import SkillList from "@/components/skills/SkillList";
import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import SectionHeading from "@/components/ui/SectionHeading";
import { LAYERS } from "@/content/layers";
import type { SkillGroup } from "@/types/api";

import styles from "./Skills.module.css";

/** All skills, by what they do in a system. In the story each group is a layer of the laptop. */
export default function Skills({ groups }: { groups: SkillGroup[] }) {
  return (
    <Beat
      id="skills"
      labelledBy="skills-title"
      steps={Math.max(1, groups.length)}
      pace={0.5}
      className={styles.skills}
    >
      <Scene side="right" className={styles.scene}>
        <SectionHeading
          id="skills-title"
          label="Skills"
          endpoint="GET /api/v1/skills/"
          quiet="What I work with,"
          strong="layer by layer."
        />
        <div className={styles.groups}>
          {groups.map(({ id, name, skills }) => (
            <BeatStep
              key={id}
              subject={name}
              details={skills.map((skill) => skill.name)}
              className={styles.group}
            >
              <h3>{name}</h3>
              {LAYERS[name] && <p className={styles.about}>{LAYERS[name]}</p>}
              <SkillList skills={skills} />
            </BeatStep>
          ))}
        </div>
      </Scene>
    </Beat>
  );
}

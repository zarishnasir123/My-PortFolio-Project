import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import SectionHeading from "@/components/ui/SectionHeading";
import { APPROACH } from "@/content/approach";

import styles from "./Approach.module.css";

/** How a project comes about, in five steps. In the story the pen writes them into the notebook. */
export default function Approach() {
  return (
    <Beat
      id="approach"
      labelledBy="approach-title"
      steps={APPROACH.length}
      pace={0.45}
      className={styles.approach}
    >
      <Scene side="right" className={styles.scene}>
        <SectionHeading
          id="approach-title"
          label="How I build software"
          quiet="From business requirements"
          strong="to reliable systems."
        />
        <div className={styles.steps}>
          {APPROACH.map(({ title, text }) => (
            <BeatStep key={title} subject={title} className={styles.step}>
              <h3>{title}</h3>
              <p>{text}</p>
            </BeatStep>
          ))}
        </div>
      </Scene>
    </Beat>
  );
}

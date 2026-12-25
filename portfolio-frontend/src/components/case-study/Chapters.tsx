import Reveal from "@/components/ui/Reveal";
import RichText from "@/components/ui/RichText";
import type { ProjectDetail } from "@/types/api";

import ChapterNav from "./ChapterNav";
import styles from "./Chapters.module.css";
import Gallery from "./Gallery";

/** The long texts of a project in the order in which they are read. */
const CHAPTERS = [
  { id: "overview", title: "Overview", field: "full_description" },
  { id: "problem", title: "The problem", field: "problem_statement" },
  { id: "solution", title: "The solution", field: "solution" },
  { id: "my-part", title: "My part", field: "personal_contributions" },
  { id: "architecture", title: "Architecture", field: "architecture" },
  { id: "features", title: "Key features", field: "key_features" },
  { id: "challenges", title: "Challenges", field: "technical_challenges" },
] as const satisfies readonly { id: string; title: string; field: keyof ProjectDetail }[];

/** An empty text has no chapter. */
export default function Chapters({ project }: { project: ProjectDetail }) {
  const written = CHAPTERS.filter(({ field }) => project[field]);
  // The first picture is already the cover.
  const pictures = project.images.filter(({ url }) => url !== project.cover_image?.url);
  const contents = [...written, ...(pictures.length > 0 ? [{ id: "screenshots", title: "Screenshots" }] : [])];

  return (
    <div className={styles.chapters}>
      <ChapterNav chapters={contents.map(({ id, title }) => ({ id, title }))} />
      <div className={styles.texts}>
        {written.map(({ id, title, field }) => (
          <section key={id} id={id} className={styles.chapter} aria-labelledby={`${id}-title`} data-chapter={id}>
            <Reveal as="h2" id={`${id}-title`}>
              {title}
            </Reveal>
            <Reveal className={styles.text}>
              <RichText titled={id === "challenges"}>{project[field]}</RichText>
            </Reveal>
          </section>
        ))}
        {pictures.length > 0 && (
          <section id="screenshots" className={styles.chapter} aria-labelledby="screenshots-title">
            <Reveal as="h2" id="screenshots-title">
              Screenshots
            </Reveal>
            <Gallery images={pictures} />
          </section>
        )}
      </div>
    </div>
  );
}

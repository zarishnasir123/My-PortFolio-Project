import ProjectRows from "@/components/projects/ProjectRows";
import ProjectSheet, { type ProjectWithChallenge } from "@/components/projects/ProjectSheet";
import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import { ButtonLink } from "@/components/ui/Button";
import { ArrowOut } from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import type { ProjectCard } from "@/types/api";

import styles from "./Projects.module.css";

export interface ProjectsProps {
  /** The ones that get a stop of their own. */
  featured: ProjectWithChallenge[];
  others: ProjectCard[];
  /** Where the code is, for the time before the first project is published. */
  githubUrl: string;
}

export default function Projects({ featured, others, githubUrl }: ProjectsProps) {
  return (
    <>
      <Beat id="projects" labelledBy="projects-title" steps={1 + featured.length} pace={0.75}>
        <Scene>
          <BeatStep side="left" className={styles.heading}>
            {featured.length > 0 ? (
              <SectionHeading
                id="projects-title"
                label="Projects"
                endpoint="GET /api/v1/projects/"
                quiet="Real problems."
                strong="Solved in the backend."
              >
                Every project here began with a problem. The case studies show how the system behind
                it works.
              </SectionHeading>
            ) : (
              <SectionHeading
                id="projects-title"
                label="Projects"
                endpoint="GET /api/v1/projects/"
                quiet="The case studies"
                strong="are on their way."
              >
                {githubUrl && "The code is already public."}
              </SectionHeading>
            )}
            {featured.length === 0 && githubUrl && (
              <ButtonLink href={githubUrl} icon={<ArrowOut />} className={styles.code}>
                See it on GitHub
              </ButtonLink>
            )}
          </BeatStep>
          {featured.map((project, index) => (
            // The text changes sides from project to project, and the laptop turns to it.
            <BeatStep key={project.slug} subject={project.slug} side={index % 2 === 0 ? "right" : "left"}>
              <ProjectSheet project={project} />
            </BeatStep>
          ))}
        </Scene>
      </Beat>

      {others.length > 0 && (
        <div className={styles.others}>
          <ProjectRows projects={others} />
        </div>
      )}
    </>
  );
}

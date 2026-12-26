import RichText from "@/components/ui/RichText";
import type { ProjectDetail } from "@/types/api";

import CaseSection from "./CaseSection";
import styles from "./CaseTexts.module.css";

/** Two parts of a case study beside each other. A text that is empty has no part. */

/** What the project does, and what I did in it: the two texts that everybody should read. */
export function Overview({ project }: { project: ProjectDetail }) {
  const { full_description, personal_contributions } = project;
  if (!full_description && !personal_contributions) return null;

  return (
    <div className={`${styles.pair} ${styles.overview}`}>
      {full_description && (
        <CaseSection id="overview" title="What it does" className={styles.lead}>
          <RichText>{full_description}</RichText>
        </CaseSection>
      )}
      {personal_contributions && (
        <CaseSection id="my-part" title="My part" className={styles.panel}>
          <RichText>{personal_contributions}</RichText>
        </CaseSection>
      )}
    </div>
  );
}

export function Problem({ project }: { project: ProjectDetail }) {
  const { problem_statement, solution } = project;
  if (!problem_statement && !solution) return null;

  return (
    <div className={`${styles.pair} ${styles.problem}`}>
      {problem_statement && (
        <CaseSection id="problem" title="The problem">
          <RichText>{problem_statement}</RichText>
        </CaseSection>
      )}
      {solution && (
        <CaseSection id="solution" title="The solution">
          <RichText>{solution}</RichText>
        </CaseSection>
      )}
    </div>
  );
}

export function Details({ project }: { project: ProjectDetail }) {
  const { architecture, key_features } = project;
  if (!architecture && !key_features) return null;

  return (
    <div className={styles.pair}>
      {architecture && (
        <CaseSection id="architecture" title="Architecture">
          <RichText lists="rows">{architecture}</RichText>
        </CaseSection>
      )}
      {key_features && (
        <CaseSection id="features" title="Key features">
          <RichText lists="rows">{key_features}</RichText>
        </CaseSection>
      )}
    </div>
  );
}

export function Challenges({ project: { technical_challenges } }: { project: ProjectDetail }) {
  if (!technical_challenges) return null;

  return (
    <CaseSection id="challenges" title="The hard parts" className={styles.single}>
      <RichText lists="cards">{technical_challenges}</RichText>
    </CaseSection>
  );
}

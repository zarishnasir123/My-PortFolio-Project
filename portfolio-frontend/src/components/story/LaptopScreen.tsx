"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

import type { StoryEngine } from "@/lib/story/engine";
import { catAnswer, contactDraft, EMPTY_DRAFT, type ContactDraft } from "@/lib/story/signals";

import styles from "./LaptopScreen.module.css";

/** What the laptop shows. It is the same content as in the texts beside it. */
export interface ScreenContent {
  person: { full_name: string; professional_title: string; location: string };
  projects: { slug: string; title: string; picture: string | null }[];
  groups: { name: string; skills: string[] }[];
  education: { institution: string; degree: string; field_of_study: string }[];
}

export interface LaptopScreenProps {
  story: StoryEngine;
  content: ScreenContent;
}

/** So many letters of what a visitor writes have room. Of a longer text the end is shown. */
const LETTERS = 118;

/**
 * The page on the screen of the laptop. It is normal HTML that the 3D scene gives the
 * perspective of the laptop in every frame, see layOnScreen(). So its text stays sharp, and
 * its pictures come from the API like everywhere else.
 */
export default function LaptopScreen({ story, content }: LaptopScreenProps) {
  const element = useRef<HTMLDivElement>(null);
  const stop = useSyncExternalStore(story.onStop, story.getStop, () => 0);
  const { beat, subject } = story.cues[stop] ?? { beat: "home", subject: "" };
  const { person, projects, groups, education } = content;
  const group = groups.find(({ name }) => name === subject);
  const cat = useSyncExternalStore(catAnswer.subscribe, catAnswer.get, () => null);
  const isPetted = beat === "about" && cat !== null;

  useLayoutEffect(() => {
    story.attachScreen(element.current);
    return () => story.attachScreen(null);
  }, [story]);

  return (
    <div ref={element} className={styles.screen}>
      <Page isOpen={beat === "home" || (beat === "about" && !isPetted)} request="GET /api/v1/profile/">
        <Json value={person} />
      </Page>
      {/* Somebody has petted the cat on her hoodie, and it answers like an API. */}
      <Page
        isOpen={isPetted}
        request="PET /hoodie/cat"
        status={cat?.status === 429 ? <span data-tone="bad">429 Too Many Pets</span> : undefined}
      >
        {cat && <Json key={JSON.stringify(cat.body)} value={cat.body as object} />}
      </Page>
      <Page isOpen={beat === "projects" && subject === ""} request="GET /api/v1/projects/">
        <Json
          value={{
            count: projects.length,
            results: projects.map(({ title }) => title),
          }}
        />
      </Page>
      {projects.map((project) => (
        <Project key={project.slug} project={project} isOpen={beat === "projects" && subject === project.slug} />
      ))}
      <Page isOpen={beat === "skills"} request="GET /api/v1/skills/">
        {group && <Json key={group.name} value={group} />}
      </Page>
      <Page isOpen={beat === "journey" || beat === "approach"} request="GET /api/v1/education/">
        <Json value={education} />
      </Page>
      <Letter isOpen={beat === "contact"} />
    </div>
  );
}

interface PageProps {
  isOpen: boolean;
  request: string;
  status?: ReactNode;
  children: ReactNode;
}

function Page({ isOpen, request, status = <span>200 OK</span>, children }: PageProps) {
  const [method, path] = request.split(" ");
  return (
    <div className={styles.page} data-open={isOpen || undefined}>
      <p className={styles.bar}>
        <b>{method}</b> {path} {status}
      </p>
      {isOpen && <div className={styles.answer}>{children}</div>}
    </div>
  );
}

/** The names of the numbers with which the API answers a message. */
const STATUS: Readonly<Record<number, string>> = {
  201: "Created",
  400: "Bad Request",
  413: "Content Too Large",
  429: "Too Many Requests",
};

/** The request that the contact form is going to send, while the visitor writes it, and its answer. */
function Letter({ isOpen }: { isOpen: boolean }) {
  const { message, field, answer } = useSyncExternalStore(
    contactDraft.subscribe,
    contactDraft.get,
    () => EMPTY_DRAFT,
  );
  const hasAnswer = answer !== null && answer !== "sending";
  let status: ReactNode = null;
  if (answer === "sending") status = <span data-tone="quiet">sending…</span>;
  else if (hasAnswer) {
    status = (
      <span data-tone={answer.status < 300 ? undefined : "bad"}>
        {answer.status} {STATUS[answer.status] ?? ""}
      </span>
    );
  }

  return (
    <Page isOpen={isOpen} request="POST /api/v1/contact/" status={status}>
      {hasAnswer ? <Json key="answer" value={answer.body ?? {}} /> : <Draft key="draft" message={message} field={field} />}
    </Page>
  );
}

function Draft({ message, field }: Pick<ContactDraft, "message" | "field">) {
  const fields = Object.keys(message) as (keyof typeof message)[];
  return (
    <pre className={styles.json} data-short data-draft>
      <span>{"{"}</span>
      {fields.map((name, index) => {
        // Written the way it is sent, with \n for a new line.
        const text = JSON.stringify(message[name]).slice(1, -1);
        return (
          <span key={name} style={{ animationDelay: `${340 + index * 90}ms` }}>
            {"  "}
            <b>&quot;{name}&quot;</b>: &quot;
            {text.length > LETTERS ? `…${text.slice(-LETTERS)}` : text}
            {/* Until somebody is in the form, the cursor waits in its first field. */}
            {name === (field ?? fields[0]) && <i className={styles.caret} />}
            &quot;{index < fields.length - 1 && ","}
          </span>
        );
      })}
      <span style={{ animationDelay: "700ms" }}>{"}"}</span>
    </pre>
  );
}

interface ProjectProps {
  project: ScreenContent["projects"][number];
  isOpen: boolean;
}

/** The picture of a project fills the screen. Without a picture there is its name. */
function Project({ project: { title, picture }, isOpen }: ProjectProps) {
  return (
    <div className={styles.page} data-open={isOpen || undefined}>
      {picture ? (
        <Image src={picture} alt="" fill sizes="50vw" className={styles.picture} />
      ) : (
        <p className={styles.name}>{title}</p>
      )}
    </div>
  );
}

/** The answer of the API, written line by line. A short one is larger. */
function Json({ value }: { value: object }) {
  const lines = JSON.stringify(value, null, 2).split("\n");
  return (
    <pre className={styles.json} data-short={lines.length < 9 || undefined}>
      {lines.map((line, index) => {
        const [, space, key, rest] = /^(\s*)("[^"]+": )?(.*)$/.exec(line) ?? [];
        return (
          <span key={index} style={{ animationDelay: `${250 + index * 90}ms` }}>
            {space}
            {key && <b>{key}</b>}
            {rest}
          </span>
        );
      })}
    </pre>
  );
}

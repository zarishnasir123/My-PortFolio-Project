import Image from "next/image";

import { addImage, deleteImage, saveImage } from "@/lib/admin/actions/images";
import { nextPosition } from "@/lib/admin/form";
import type { AdminProject } from "@/types/admin";

import AdminForm from "./AdminForm";
import ConfirmButton from "./ConfirmButton";
import { FieldRow, TextField } from "./Field";
import Panel, { Fold } from "./Panel";
import PictureField from "./PictureField";
import styles from "./ProjectImages.module.css";

export default function ProjectImages({ project: { slug, images } }: { project: AdminProject }) {
  return (
    <Panel
      title="Screenshots"
      text="The first one is the cover: it is on the laptop of the start page and opens the case study. The others follow at the end of the case study."
    >
      {images.length > 0 && (
        <div>
          {images.map(({ id, alt_text, caption, display_order }, index) => (
            <Fold
              key={id}
              summary={
                <>
                  <span className={styles.thumbnail}>
                    {/* A draft is private, so its pictures come through the dashboard and not from Django. */}
                    <Image src={`/admin/media/${slug}/${id}`} alt="" fill unoptimized />
                  </span>
                  <span className={styles.name}>
                    {alt_text}
                    {index === 0 && <strong>Cover</strong>}
                  </span>
                </>
              }
            >
              <AdminForm action={saveImage.bind(null, slug, id)}>
                <ImageTexts alt_text={alt_text} caption={caption} display_order={display_order} />
              </AdminForm>
              <div>
                <ConfirmButton
                  label="Delete picture"
                  question="Delete this picture?"
                  text="To replace a picture, delete it and upload the new one. A copy may stay online for a few hours."
                  action={deleteImage.bind(null, slug, id)}
                />
              </div>
            </Fold>
          ))}
        </div>
      )}

      <AdminForm action={addImage.bind(null, slug)} submit="Upload" pending="Uploading…" startsOver>
        <PictureField name="image" label="New picture" />
        <ImageTexts display_order={nextPosition(images)} />
      </AdminForm>
    </Panel>
  );
}

interface ImageTextsProps {
  alt_text?: string;
  caption?: string;
  display_order: number;
}

function ImageTexts({ alt_text, caption, display_order }: ImageTextsProps) {
  return (
    <>
      <TextField
        name="alt_text"
        label="What it shows"
        hint="For people who cannot see it, and for search engines. For example: Dispatcher dashboard with a live map of all riders."
        defaultValue={alt_text}
        maxLength={200}
        required
      />
      <FieldRow>
        <TextField name="caption" label="Caption" hint="Below the picture. It may stay empty." defaultValue={caption} maxLength={200} />
        <TextField name="display_order" label="Position" hint="The smallest number comes first." type="number" min={0} defaultValue={display_order} />
      </FieldRow>
    </>
  );
}

import Image from "next/image";

import { deletePhoto, savePhoto } from "@/lib/admin/actions/profile";

import AdminForm from "./AdminForm";
import ConfirmButton from "./ConfirmButton";
import Panel from "./Panel";
import PictureField from "./PictureField";
import styles from "./ProfilePhoto.module.css";

/** The photo has one address for all times, so visitors may see the old one for a few hours. */
export default function ProfilePhoto({ url }: { url: string | null }) {
  return (
    <Panel
      title="Photo"
      text="The story shows your character. The photo is only on the version without motion. After a change, the old one may still show for a few hours."
    >
      {url && (
        <div className={styles.now}>
          <span className={styles.photo}>
            <Image src={url} alt="Your photo as it is now" fill unoptimized />
          </span>
          <ConfirmButton
            label="Delete photo"
            question="Delete your photo?"
            text="The page works without one as well."
            action={deletePhoto}
          />
        </div>
      )}
      <AdminForm action={savePhoto} submit="Upload" pending="Uploading…" startsOver>
        <PictureField name="photo" label={url ? "Another photo" : "New photo"} />
      </AdminForm>
    </Panel>
  );
}

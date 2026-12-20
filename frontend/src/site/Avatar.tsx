import { useState } from "react";

import type { TeamMember } from "./team";

export function Avatar({
  member,
  large = false,
}: {
  member: TeamMember;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={`avatar avatar-${member.tone} ${large ? "avatar-lg" : ""}`}>
      {failed ? (
        member.initials
      ) : (
        <img
          src={member.photo}
          alt={`Portrait of ${member.name}`}
          style={{ objectPosition: member.photoPosition }}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

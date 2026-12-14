import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { FileScope } from "./fs/scope.ts";
import { sandboxSpaceMounts, sandboxSpacePolicy, type SandboxSpace } from "./sandbox-credentials.ts";

const BUCKET = "b";
const team: FileScope = { kind: "org", organizationId: "org1" };
const member: FileScope = { kind: "user", organizationId: "org1", userId: "u1" };
const OBJECT_ACTIONS = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"] as const;
const TEAM_SKILLS_DENY = {
  Effect: "Deny",
  Action: ["s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"],
  Resource: ["arn:aws:s3:::b/org1/team/skills", "arn:aws:s3:::b/org1/team/skills/*"],
};

type Statement = { Effect: string; Action: string[]; Resource: string | string[]; Condition?: { StringLike: { "s3:prefix": string[] } } };

/** S3's `*` in a policy matches any characters, a slash included. */
function wildcard(pattern: string): RegExp {
  return new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
}

/** Whether the session policy allows the action on the key (an object action) or the listing of the prefix (s3:ListBucket). */
function allows(policy: string, action: typeof OBJECT_ACTIONS[number] | "s3:AbortMultipartUpload" | "s3:ListBucket", target: string): boolean {
  const statements = (JSON.parse(policy) as { Statement: Statement[] }).Statement;
  const matches = statements.filter((statement) => {
    if (!statement.Action.includes(action)) return false;
    if (action === "s3:ListBucket") {
      return statement.Resource === `arn:aws:s3:::${BUCKET}` && (statement.Condition?.StringLike["s3:prefix"] ?? []).some((pattern) => wildcard(pattern).test(target));
    }
    return [statement.Resource].flat().some((resource) => wildcard(resource).test(`arn:aws:s3:::${BUCKET}/${target}`));
  });
  return matches.some((statement) => statement.Effect === "Allow") && !matches.some((statement) => statement.Effect === "Deny");
}

describe("sandboxSpaceMounts", () => {
  it("gives the team's space the team's whole space, and a member's space also its own", () => {
    assert.deepEqual(sandboxSpaceMounts(team), { team: "org1/team", member: null, linkedMember: null });
    assert.deepEqual(sandboxSpaceMounts(member), { team: "org1/team", member: "org1/member/u1", linkedMember: null });
  });

  it("adds the other side of a link, for a member's space only", () => {
    assert.deepEqual(sandboxSpaceMounts({ ...member, linkedUserId: "u2" }), { team: "org1/team", member: "org1/member/u1", linkedMember: "org1/member/u2" });
    assert.deepEqual(sandboxSpaceMounts({ ...member, linkedUserId: null }), { team: "org1/team", member: "org1/member/u1", linkedMember: null });
    // A group's sandbox has no personal space, so no link to speak of; and nobody is linked to themselves.
    assert.throws(() => sandboxSpaceMounts({ ...team, linkedUserId: "u2" }), /linked_user_invalid/);
    assert.throws(() => sandboxSpaceMounts({ ...member, linkedUserId: "u1" }), /linked_user_invalid/);
    for (const id of ["*", "a/b", "../u2", "a?", "a".repeat(129)]) {
      assert.throws(() => sandboxSpaceMounts({ ...member, linkedUserId: id }), /linked_user_invalid/, id);
    }
  });

  it("refuses an id that would widen the patterns", () => {
    for (const id of ["", "*", "Org*", "a/b", "../other", "a?", "a".repeat(129)]) {
      assert.throws(() => sandboxSpaceMounts({ kind: "org", organizationId: id }), /organization_id_invalid/, id);
      assert.throws(() => sandboxSpaceMounts({ kind: "user", organizationId: id, userId: "u1" }), /organization_id_invalid/, id);
      assert.throws(() => sandboxSpaceMounts({ kind: "user", organizationId: "org1", userId: id }), /user_id_invalid/, id);
    }
  });
});

describe("sandboxSpacePolicy", () => {
  it("covers the team's space and nothing else", () => {
    assert.deepEqual(JSON.parse(sandboxSpacePolicy({ bucket: BUCKET, space: team })), {
      Version: "2012-10-17",
      Statement: [
        { Effect: "Allow", Action: ["s3:ListBucket"], Resource: "arn:aws:s3:::b", Condition: { StringLike: { "s3:prefix": ["org1/team", "org1/team/*"] } } },
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
          Resource: ["arn:aws:s3:::b/org1/team/*"],
        },
        TEAM_SKILLS_DENY,
        // The mounted prefix's own key: read, so that s3fs finds it missing instead of forbidden.
        { Effect: "Allow", Action: ["s3:GetObject"], Resource: ["arn:aws:s3:::b/org1/team"] },
      ],
    });
  });

  it("covers a member's own space and the team space with skills read-only", () => {
    assert.deepEqual(JSON.parse(sandboxSpacePolicy({ bucket: BUCKET, space: member })), {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: "arn:aws:s3:::b",
          Condition: { StringLike: { "s3:prefix": ["org1/team", "org1/team/*", "org1/member/u1", "org1/member/u1/*"] } },
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
          Resource: ["arn:aws:s3:::b/org1/team/*", "arn:aws:s3:::b/org1/member/u1/*"],
        },
        TEAM_SKILLS_DENY,
        // The mounted prefixes' own keys: read, so that s3fs finds them missing instead of forbidden.
        { Effect: "Allow", Action: ["s3:GetObject"], Resource: ["arn:aws:s3:::b/org1/team", "arn:aws:s3:::b/org1/member/u1"] },
      ],
    });
  });

  it("gives a linked member read and list on the other side's space, and nothing that changes it", () => {
    const linked: SandboxSpace = { ...member, linkedUserId: "u2" };
    const policy = sandboxSpacePolicy({ bucket: BUCKET, space: linked });
    assert.deepEqual(JSON.parse(policy), {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket"],
          Resource: "arn:aws:s3:::b",
          Condition: { StringLike: { "s3:prefix": ["org1/team", "org1/team/*", "org1/member/u1", "org1/member/u1/*", "org1/member/u2", "org1/member/u2/*"] } },
        },
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload", "s3:ListMultipartUploadParts"],
          Resource: ["arn:aws:s3:::b/org1/team/*", "arn:aws:s3:::b/org1/member/u1/*"],
        },
        TEAM_SKILLS_DENY,
        { Effect: "Allow", Action: ["s3:GetObject"], Resource: ["arn:aws:s3:::b/org1/member/u2/*"] },
        { Effect: "Allow", Action: ["s3:GetObject"], Resource: ["arn:aws:s3:::b/org1/team", "arn:aws:s3:::b/org1/member/u1", "arn:aws:s3:::b/org1/member/u2"] },
      ],
    });
    for (const key of ["org1/member/u2/workspace/memory/core.md", "org1/member/u2/anything"]) {
      assert.equal(allows(policy, "s3:GetObject", key), true, key);
      assert.equal(allows(policy, "s3:PutObject", key), false, key);
      assert.equal(allows(policy, "s3:DeleteObject", key), false, key);
    }
    assert.equal(allows(policy, "s3:ListBucket", "org1/member/u2/workspace/"), true);
    // Not a third member's, and the unlinked member's own policy does not name the linked one at all.
    for (const key of ["org1/member/u3/workspace/a.txt", "org1/member/u2x/a.txt"]) assert.equal(allows(policy, "s3:GetObject", key), false, key);
    assert.equal(allows(policy, "s3:ListBucket", "org1/member/u3/"), false);
    const unlinked = sandboxSpacePolicy({ bucket: BUCKET, space: member });
    assert.equal(allows(unlinked, "s3:GetObject", "org1/member/u2/workspace/a.txt"), false);
    assert.equal(allows(unlinked, "s3:ListBucket", "org1/member/u2/"), false);
    // Another organization's id as the linked user cannot name another organization: the prefix is built in this one.
    assert.equal(allows(policy, "s3:GetObject", "org2/member/u2/workspace/a.txt"), false);
  });

  it("refuses an id that would widen the patterns", () => {
    for (const id of ["", "*", "Org*", "a/b", "../other", "a?", "a".repeat(129)]) {
      assert.throws(() => sandboxSpacePolicy({ bucket: BUCKET, space: { kind: "org", organizationId: id } }), /organization_id_invalid/, id);
      assert.throws(() => sandboxSpacePolicy({ bucket: BUCKET, space: { kind: "user", organizationId: "org1", userId: id } }), /user_id_invalid/, id);
    }
  });

  it("lets a member write its own files and the team's workspace", () => {
    const policy = sandboxSpacePolicy({ bucket: BUCKET, space: member });
    for (const action of OBJECT_ACTIONS) {
      for (const key of [
        "org1/member/u1/workspace/a.txt",
        "org1/team/workspace/inbox/x.txt",
        "org1/team/workspace/outputs/x.txt",
      ]) {
        assert.equal(allows(policy, action, key), true, `${action} ${key}`);
      }
      for (const key of [
        "org1/member/u2/workspace/a.txt",
        "org1/member/u1x/a.txt",
        "org1/teams/x",
        "org1/skills/blobs/abc",
        "org2/member/u1/workspace/a.txt",
        "org2/team/skills/report/SKILL.md",
      ]) {
        assert.equal(allows(policy, action, key), false, `${action} ${key}`);
      }
    }
    // The mounted prefixes' own keys can only be read.
    for (const key of ["org1/team", "org1/member/u1"]) {
      assert.equal(allows(policy, "s3:GetObject", key), true, key);
      assert.equal(allows(policy, "s3:PutObject", key), false, key);
      assert.equal(allows(policy, "s3:DeleteObject", key), false, key);
    }

    for (const prefix of ["org1/member/u1/workspace/", "org1/team/", "org1/team/workspace/", "org1/team/skills/", "org1/team/skills/report/"]) {
      assert.equal(allows(policy, "s3:ListBucket", prefix), true, prefix);
    }
    for (const prefix of ["org1/", "org1/member/", "org1/member/u2/", "org2/team/skills/", ""]) {
      assert.equal(allows(policy, "s3:ListBucket", prefix), false, prefix);
    }
  });

  it("lets everyone read and list team skills and permits changes only with the writable flag", () => {
    const readOnly = sandboxSpacePolicy({ bucket: BUCKET, space: member });
    const writable = sandboxSpacePolicy({ bucket: BUCKET, space: { ...member, teamSkillsWritable: true } });
    for (const key of ["org1/team/skills", "org1/team/skills/", "org1/team/skills/x/SKILL.md"]) {
      assert.equal(allows(readOnly, "s3:GetObject", key), true, key);
      assert.equal(allows(readOnly, "s3:ListBucket", key), true, key);
      for (const action of ["s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload"] as const) {
        assert.equal(allows(readOnly, action, key), false, key);
        assert.equal(allows(writable, action, key), true, key);
      }
    }
    assert.equal(allows(readOnly, "s3:PutObject", "org1/team/workspace/a"), true);
  });

  it("lets the team's space reach its own files and no member's", () => {
    const policy = sandboxSpacePolicy({ bucket: BUCKET, space: team });
    for (const action of OBJECT_ACTIONS) {
      assert.equal(allows(policy, action, "org1/team/workspace/x.txt"), true, action);
      assert.equal(allows(policy, action, "org1/team/skills/report/SKILL.md"), action === "s3:GetObject", action);
      for (const key of ["org1/member/u1/workspace/a.txt", "org1/skills/blobs/abc", "org2/team/workspace/x"]) assert.equal(allows(policy, action, key), false, `${action} ${key}`);
    }
    assert.equal(allows(policy, "s3:ListBucket", "org1/team/workspace/"), true);
    assert.equal(allows(policy, "s3:ListBucket", "org1/team/skills/"), true);
    for (const prefix of ["org1/", "org1/member/u1/", ""]) assert.equal(allows(policy, "s3:ListBucket", prefix), false, prefix);
  });

  it("never reaches the organization's meta/ prefix, where the skill read counters are", () => {
    for (const space of [team, member, { ...member, linkedUserId: "u2" }]) {
      const policy = sandboxSpacePolicy({ bucket: BUCKET, space });
      for (const action of OBJECT_ACTIONS) {
        for (const key of ["org1/meta/skill-reads/report.json", "org1/meta/skill-reads/", "org1/meta", "org1/meta/x"]) {
          assert.equal(allows(policy, action, key), false, `${space.kind} ${action} ${key}`);
        }
      }
      for (const prefix of ["org1/meta/", "org1/meta/skill-reads/", "org1/meta"]) assert.equal(allows(policy, "s3:ListBucket", prefix), false, `${space.kind} list ${prefix}`);
    }
  });

  it("grants nothing under another organization's prefix, to a member or to the team, down to the policy document", () => {
    for (const space of [team, member, { ...member, linkedUserId: "u2" }]) {
      const policy = sandboxSpacePolicy({ bucket: BUCKET, space });
      const statements = (JSON.parse(policy) as { Statement: Statement[] }).Statement;
      // Every resource and every listing condition names organization org1's prefixes and nothing else: no wildcard
      // reaches a sibling, such as org10 or org1x, or the bucket's other organizations.
      const resources = statements.flatMap((statement) => (statement.Resource === `arn:aws:s3:::${BUCKET}` ? [] : [statement.Resource].flat()));
      assert.ok(resources.length > 0);
      for (const resource of resources) assert.match(resource, new RegExp(`^arn:aws:s3:::${BUCKET}/org1/(team(/skills)?|member/u[12])(/\\*)?$`), resource);
      const patterns = statements.flatMap((statement) => statement.Condition?.StringLike["s3:prefix"] ?? []);
      assert.ok(patterns.length > 0);
      for (const pattern of patterns) assert.match(pattern, /^org1\/(team|member\/u[12])(\/\*)?$/, pattern);
      // And as the evaluator reads them: the bucket's other organizations, one with an id that starts like this one's included.
      for (const other of ["org2", "org10", "org1x", "Org1", "org1-b", ""]) {
        for (const action of OBJECT_ACTIONS) {
          for (const key of [`${other}/team/workspace/a.txt`, `${other}/member/u1/workspace/a.txt`, `${other}/team`, `${other}/member/u1`]) {
            assert.equal(allows(policy, action, key), false, `${space.kind} ${action} ${key}`);
          }
        }
        for (const prefix of [`${other}/`, `${other}/team/`, `${other}/team/workspace/`, `${other}/member/u1/`]) {
          assert.equal(allows(policy, "s3:ListBucket", prefix), false, `${space.kind} list ${prefix}`);
        }
      }
    }
    // A policy for the same ids in another organization names that organization only.
    const other = sandboxSpacePolicy({ bucket: BUCKET, space: { kind: "user", organizationId: "org2", userId: "u1" } });
    assert.equal(allows(other, "s3:GetObject", "org1/member/u1/workspace/a.txt"), false);
    assert.equal(allows(other, "s3:GetObject", "org2/member/u1/workspace/a.txt"), true);
  });

  it("stays within the 2048 characters STS allows for a session policy, for the longest ids and a long bucket name", () => {
    const bucket = "waka-s3-production-with-a-long-name-xyz".padEnd(40, "x");
    assert.equal(bucket.length, 40);
    const id = (letter: string) => letter.repeat(32);
    const space: FileScope = { kind: "user", organizationId: id("o"), userId: id("u") };
    assert.ok(sandboxSpacePolicy({ bucket, space }).length < 2048);
    assert.ok(sandboxSpacePolicy({ bucket, space: { kind: "org", organizationId: id("o") } }).length < 2048);
    assert.ok(sandboxSpacePolicy({ bucket, space: { ...space, linkedUserId: id("v") } }).length < 2048);
  });
});

it("keeps server memory outside every sandbox grant, including an org named like the reserved prefix", () => {
  for (const space of [team, member, { ...member, organizationId: "_eve-memory" }]) {
    const policy = sandboxSpacePolicy({ bucket: BUCKET, space });
    for (const action of [...OBJECT_ACTIONS, "s3:ListBucket"] as const) {
      assert.equal(allows(policy, action, "_eve-memory/v1/test/key.md"), false);
    }
  }
});

import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { DEMO_USERS } from "../src/db/seed.js";
import type { DocumentDetail } from "../src/services/documentService.js";
import { InMemoryDocumentService } from "./inMemoryDocService.js";

const ALICE = DEMO_USERS[0];
const BOB = DEMO_USERS[1];
const CAROL = DEMO_USERS[2];

describe("Sharing & Access Control API", () => {
  it("requires valid X-User-Id header on protected document routes", async () => {
    const app = await buildApp({
      docService: new InMemoryDocumentService(),
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    const usersRes = await app.inject({ method: "GET", url: "/api/users" });
    expect(usersRes.statusCode).toBe(200);
    expect(usersRes.json().data).toHaveLength(3);

    const noHeaderRes = await app.inject({ method: "GET", url: "/api/documents" });
    expect(noHeaderRes.statusCode).toBe(401);

    const unknownUserRes = await app.inject({
      method: "GET",
      url: "/api/documents",
      headers: { "x-user-id": "00000000-0000-4000-8000-999999999999" },
    });
    expect(unknownUserRes.statusCode).toBe(401);

    await app.close();
  });

  it("enforces ownership, sharing, collaborator rename, and access revocation", async () => {
    const service = new InMemoryDocumentService();
    const app = await buildApp({
      docService: service,
      checkDb: async () => true,
      enableHocuspocus: false,
    });

    const aliceHeaders = { "x-user-id": ALICE.id };
    const bobHeaders = { "x-user-id": BOB.id };
    const carolHeaders = { "x-user-id": CAROL.id };

    // Alice creates a document
    const createRes = await app.inject({
      method: "POST",
      url: "/api/documents",
      headers: aliceHeaders,
      payload: { title: "Team Roadmap" },
    });
    expect(createRes.statusCode).toBe(201);
    const doc = createRes.json().data as DocumentDetail;

    // Unshared user (Bob) cannot access or mutate it
    expect(
      (await app.inject({ method: "GET", url: `/api/documents/${doc.id}`, headers: bobHeaders }))
        .statusCode
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/documents/${doc.id}`,
          headers: bobHeaders,
          payload: { title: "Hijacked" },
        })
      ).statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: "DELETE", url: `/api/documents/${doc.id}`, headers: bobHeaders }))
        .statusCode
    ).toBe(403);

    // Owner cannot share with self (400) or non-existent user (404)
    const selfShareRes = await app.inject({
      method: "POST",
      url: `/api/documents/${doc.id}/shares`,
      headers: aliceHeaders,
      payload: { email: ALICE.email },
    });
    expect(selfShareRes.statusCode).toBe(400);

    const unknownShareRes = await app.inject({
      method: "POST",
      url: `/api/documents/${doc.id}/shares`,
      headers: aliceHeaders,
      payload: { email: "nobody@collabdocs.demo" },
    });
    expect(unknownShareRes.statusCode).toBe(404);

    // Owner shares document with Bob
    const shareRes = await app.inject({
      method: "POST",
      url: `/api/documents/${doc.id}/shares`,
      headers: aliceHeaders,
      payload: { email: BOB.email },
    });
    expect(shareRes.statusCode).toBe(201);
    expect(shareRes.json().data.user.id).toBe(BOB.id);

    // Bob sees it under "shared", not "owned"
    const bobListRes = await app.inject({
      method: "GET",
      url: "/api/documents",
      headers: bobHeaders,
    });
    expect(bobListRes.statusCode).toBe(200);
    expect(bobListRes.json().data.owned).toHaveLength(0);
    expect(bobListRes.json().data.shared).toHaveLength(1);
    expect(bobListRes.json().data.shared[0].owner.name).toBe(ALICE.name);
    expect(bobListRes.json().data.shared[0].accessRole).toBe("editor");

    // Shared collaborator (Bob) can read and rename the document
    const bobGetRes = await app.inject({
      method: "GET",
      url: `/api/documents/${doc.id}`,
      headers: bobHeaders,
    });
    expect(bobGetRes.statusCode).toBe(200);

    const bobRenameRes = await app.inject({
      method: "PATCH",
      url: `/api/documents/${doc.id}`,
      headers: bobHeaders,
      payload: { title: "Team Roadmap v2" },
    });
    expect(bobRenameRes.statusCode).toBe(200);
    expect(bobRenameRes.json().data.title).toBe("Team Roadmap v2");

    // Shared collaborator (Bob) cannot delete or manage sharing (403)
    expect(
      (await app.inject({ method: "DELETE", url: `/api/documents/${doc.id}`, headers: bobHeaders }))
        .statusCode
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: "GET",
          url: `/api/documents/${doc.id}/shares`,
          headers: bobHeaders,
        })
      ).statusCode
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/documents/${doc.id}/shares`,
          headers: bobHeaders,
          payload: { email: CAROL.email },
        })
      ).statusCode
    ).toBe(403);

    // Uninvited user (Carol) still receives 403
    expect(
      (await app.inject({ method: "GET", url: `/api/documents/${doc.id}`, headers: carolHeaders }))
        .statusCode
    ).toBe(403);

    // Owner revokes Bob's access
    const revokeRes = await app.inject({
      method: "DELETE",
      url: `/api/documents/${doc.id}/shares/${BOB.id}`,
      headers: aliceHeaders,
    });
    expect(revokeRes.statusCode).toBe(200);

    // Bob immediately loses access
    expect(
      (await app.inject({ method: "GET", url: `/api/documents/${doc.id}`, headers: bobHeaders }))
        .statusCode
    ).toBe(403);
    const bobListAfter = await app.inject({
      method: "GET",
      url: "/api/documents",
      headers: bobHeaders,
    });
    expect(bobListAfter.json().data.shared).toHaveLength(0);

    await app.close();
  });
});

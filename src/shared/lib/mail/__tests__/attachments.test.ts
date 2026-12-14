// @vitest-environment node
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it, vi } from "vitest";
import {
  MAIL_ATTACHMENT_TYPES,
  attachmentBudget,
  isAttachmentShape,
  resolveAttachments,
  toAttachmentReferences,
  validateAttachments,
} from "@/shared/lib/mail/attachments";
import {
  type MailAttachmentSource,
  MailAttachmentForbiddenError,
  MailAttachmentTooLargeError,
  defineMailAttachmentSource,
} from "@/shared/lib/mail/attachment-sources";

const DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function file(filename: string, contentType: string) {
  return { filename, contentType, content: new Uint8Array(4) };
}

const BUDGET = { maxBytes: 1000 };

const REFERENCE = {
  filename: "invoice-42.pdf",
  contentType: "application/pdf",
  source: "storage",
  key: "orgs/org-a/invoices/42.pdf",
  organizationId: "org-a",
};

describe("MAIL_ATTACHMENT_TYPES", () => {
  it("lists exactly the allowed types with their extensions", () => {
    expect(
      Object.fromEntries(
        Object.entries(MAIL_ATTACHMENT_TYPES).map(([type, extensions]) => [
          type,
          [...extensions].sort(),
        ]),
      ),
    ).toEqual({
      "application/pdf": ["pdf"],
      "image/png": ["png"],
      "image/jpeg": ["jpeg", "jpg"],
      "image/gif": ["gif"],
      "image/webp": ["webp"],
      "text/plain": ["txt"],
      "text/csv": ["csv"],
      "text/calendar": ["ics"],
      [DOCX]: ["docx"],
      [XLSX]: ["xlsx"],
    });
  });
});

describe("validateAttachments", () => {
  it("accepts an empty list", () => {
    expect(validateAttachments([])).toBeNull();
  });

  it.each([
    ["a.pdf", "application/pdf"],
    ["a.png", "image/png"],
    ["a.jpg", "image/jpeg"],
    ["a.jpeg", "image/jpeg"],
    ["a.gif", "image/gif"],
    ["a.webp", "image/webp"],
    ["a.txt", "text/plain"],
    ["a.csv", "text/csv"],
    ["a.ics", "text/calendar"],
    ["a.docx", DOCX],
    ["a.xlsx", XLSX],
    ["A.JPG", "image/jpeg"],
    ["report.final.pdf", "application/pdf"],
  ])("accepts %s as %s", (filename, contentType) => {
    expect(validateAttachments([file(filename, contentType)])).toBeNull();
  });

  it.each([
    ["a.html", "text/html"],
    ["a.svg", "image/svg+xml"],
    ["a.exe", "application/pdf"],
    ["a.png", "application/pdf"],
    ["a.pdf", "image/png"],
    ["a.jpg", "image/png"],
    ["a.docx", XLSX],
    ["noextension", "application/pdf"],
    ["a.pdf.exe", "application/pdf"],
    ["a.pdf", "application/pdf; charset=utf-8"],
    ["a.pdf", "application/octet-stream"],
    ["a.pdf", ""],
  ])("refuses %s as %j with mail.attachment-type", (filename, contentType) => {
    expect(validateAttachments([file(filename, contentType)])).toBe(
      "mail.attachment-type",
    );
  });

  it.each(["", "a/b.pdf", "a\\b.pdf", "a\rb.pdf", "a\nb.pdf", "../a.pdf"])(
    "refuses filename %j with mail.invalid-header",
    (filename) => {
      expect(validateAttachments([file(filename, "application/pdf")])).toBe(
        "mail.invalid-header",
      );
    },
  );

  it.each([
    ["a right-to-left override", "x\u202Etxt.pdf"],
    ["a zero-width space", "x\u200Bb.pdf"],
    ["a C1 control", "x\u0085b.pdf"],
    ["a line separator", "x\u2028b.pdf"],
    ["a paragraph separator", "x\u2029b.pdf"],
  ])(
    "refuses a filename with %s as mail.invalid-header",
    (_label, filename) => {
      expect(validateAttachments([file(filename, "application/pdf")])).toBe(
        "mail.invalid-header",
      );
    },
  );

  test.prop([
    fc
      .integer({ min: 0, max: 0x10ffff })
      .map((code) => String.fromCodePoint(code))
      .filter((character) => /[\p{Cc}\p{Cf}]/u.test(character)),
    fc.stringMatching(/^[a-z]{0,10}$/),
    fc.stringMatching(/^[a-z]{0,10}$/),
  ])(
    "refuses any filename containing a control or format character",
    (character, left, right) => {
      expect(
        validateAttachments([
          file(`${left}${character}${right}.pdf`, "application/pdf"),
        ]),
      ).toBe("mail.invalid-header");
    },
  );

  it("accepts 255 characters and refuses 256", () => {
    expect(
      validateAttachments([file(`${"a".repeat(251)}.pdf`, "application/pdf")]),
    ).toBeNull();
    expect(
      validateAttachments([file(`${"a".repeat(252)}.pdf`, "application/pdf")]),
    ).toBe("mail.invalid-header");
  });

  it("accepts 10 attachments and refuses 11 with mail.too-large", () => {
    const one = file("a.pdf", "application/pdf");

    expect(
      validateAttachments(Array.from({ length: 10 }, () => one)),
    ).toBeNull();
    expect(validateAttachments(Array.from({ length: 11 }, () => one))).toBe(
      "mail.too-large",
    );
  });

  it("validates references by filename and type as well", () => {
    expect(validateAttachments([REFERENCE])).toBeNull();
    expect(
      validateAttachments([{ ...REFERENCE, contentType: "text/html" }]),
    ).toBe("mail.attachment-type");
    expect(validateAttachments([{ ...REFERENCE, filename: "../x.pdf" }])).toBe(
      "mail.invalid-header",
    );
  });

  it("reports the failing attachment when only a later one is bad", () => {
    expect(
      validateAttachments([
        file("a.pdf", "application/pdf"),
        file("b.exe", "application/pdf"),
      ]),
    ).toBe("mail.attachment-type");
  });

  test.prop([
    fc.constantFrom(...Object.entries(MAIL_ATTACHMENT_TYPES)),
    fc.stringMatching(/^[A-Za-z0-9_-]{1,40}$/),
    fc.boolean(),
  ])(
    "accepts any base name with an extension of its own type in any letter case",
    ([type, extensions], stem, upper) => {
      for (const extension of extensions) {
        const written = upper ? extension.toUpperCase() : extension;
        expect(
          validateAttachments([file(`${stem}.${written}`, type)]),
        ).toBeNull();
      }
    },
  );

  test.prop([
    fc.constantFrom(...Object.entries(MAIL_ATTACHMENT_TYPES)),
    fc.constantFrom(...Object.entries(MAIL_ATTACHMENT_TYPES)),
    fc.stringMatching(/^[A-Za-z0-9_-]{1,40}$/),
  ])(
    "refuses an extension that belongs to a different type",
    ([type], [otherType, otherExtensions], stem) => {
      fc.pre(type !== otherType);
      fc.pre(!MAIL_ATTACHMENT_TYPES[type]?.includes(otherExtensions[0] ?? ""));
      expect(
        validateAttachments([file(`${stem}.${otherExtensions[0]}`, type)]),
      ).toBe("mail.attachment-type");
    },
  );

  test.prop([fc.integer({ min: 0, max: 30 })])(
    "refuses a list exactly when it has more than 10 attachments",
    (count) => {
      const list = Array.from({ length: count }, () =>
        file("a.pdf", "application/pdf"),
      );

      expect(validateAttachments(list)).toBe(
        count > 10 ? "mail.too-large" : null,
      );
    },
  );

  test.prop([
    fc.constantFrom("/", "\\", "\r", "\n"),
    fc.stringMatching(/^[a-z]{0,10}$/),
    fc.stringMatching(/^[a-z]{0,10}$/),
  ])(
    "refuses any filename containing a path separator or a line break",
    (bad, left, right) => {
      expect(
        validateAttachments([
          file(`${left}${bad}${right}.pdf`, "application/pdf"),
        ]),
      ).toBe("mail.invalid-header");
    },
  );

  test.prop([fc.integer({ min: 1, max: 400 })])(
    "refuses a filename exactly when it is longer than 255 characters",
    (length) => {
      const name = `${"a".repeat(Math.max(length - 4, 1))}.pdf`;
      const verdict = validateAttachments([file(name, "application/pdf")]);

      expect(verdict).toBe(name.length > 255 ? "mail.invalid-header" : null);
    },
  );
});

describe("resolveAttachments", () => {
  it("passes in-memory attachments through with their bytes", async () => {
    const content = new Uint8Array([1, 2, 3]);

    const resolved = await resolveAttachments(
      [{ filename: "a.pdf", contentType: "application/pdf", content }],
      "org-a",
      {},
      BUDGET,
    );

    expect(resolved).toEqual([
      { filename: "a.pdf", contentType: "application/pdf", content },
    ]);
  });

  it("reads a reference from its named source with the reference and the organization", async () => {
    const read = vi.fn(async () => new Uint8Array([9, 9]));

    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      {
        storage: defineMailAttachmentSource({ read }),
      },
      BUDGET,
    );

    expect(read).toHaveBeenCalledWith(REFERENCE, "org-a", BUDGET);
    expect(resolved).toEqual([
      {
        filename: "invoice-42.pdf",
        contentType: "application/pdf",
        content: new Uint8Array([9, 9]),
      },
    ]);
  });

  it("keeps the order of the list when mixing bytes and references", async () => {
    const read = vi.fn(async () => new Uint8Array([2]));

    const resolved = await resolveAttachments(
      [
        {
          filename: "first.pdf",
          contentType: "application/pdf",
          content: new Uint8Array([1]),
        },
        { ...REFERENCE, filename: "second.pdf" },
      ],
      "org-a",
      { storage: { read } },
      BUDGET,
    );

    expect(Array.isArray(resolved)).toBe(true);
    expect((resolved as { filename: string }[]).map((r) => r.filename)).toEqual(
      ["first.pdf", "second.pdf"],
    );
  });

  it("returns mail.attachment-forbidden for another organization without reading", async () => {
    const read = vi.fn(async () => new Uint8Array([1]));

    const resolved = await resolveAttachments(
      [{ ...REFERENCE, organizationId: "org-b" }],
      "org-a",
      { storage: { read } },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachment-forbidden");
    expect(read).not.toHaveBeenCalled();
  });

  it("returns mail.attachment-forbidden for a reference with an organization when the message has none", async () => {
    const read = vi.fn(async () => new Uint8Array([1]));

    const resolved = await resolveAttachments(
      [REFERENCE],
      null,
      {
        storage: { read },
      },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachment-forbidden");
    expect(read).not.toHaveBeenCalled();
  });

  it("returns mail.attachment-forbidden for a global reference on an organization message", async () => {
    const read = vi.fn(async () => new Uint8Array([1]));

    const resolved = await resolveAttachments(
      [{ ...REFERENCE, organizationId: null }],
      "org-a",
      { storage: { read } },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachment-forbidden");
    expect(read).not.toHaveBeenCalled();
  });

  it("returns mail.attachment-forbidden when the source throws MailAttachmentForbiddenError", async () => {
    const read = vi.fn(async () => {
      throw new MailAttachmentForbiddenError();
    });

    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      {
        storage: { read },
      },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachment-forbidden");
  });

  it("returns mail.attachment-not-found when the source answers null", async () => {
    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      {
        storage: { read: async () => null },
      },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachment-not-found");
  });

  it("returns mail.attachments-unsupported for a source that is not registered", async () => {
    const read = vi.fn(async () => new Uint8Array([1]));

    const resolved = await resolveAttachments(
      [{ ...REFERENCE, source: "unknown" }],
      "org-a",
      { storage: { read } },
      BUDGET,
    );

    expect(resolved).toBe("mail.attachments-unsupported");
    expect(read).not.toHaveBeenCalled();
  });

  it("returns mail.attachments-unsupported when no source is registered at all", async () => {
    expect(await resolveAttachments([REFERENCE], "org-a", {}, BUDGET)).toBe(
      "mail.attachments-unsupported",
    );
  });

  it("does not resolve a source through the prototype chain", async () => {
    expect(
      await resolveAttachments(
        [{ ...REFERENCE, source: "constructor" }],
        "org-a",
        {},
        BUDGET,
      ),
    ).toBe("mail.attachments-unsupported");
  });

  it("lets an unexpected source error propagate", async () => {
    const read = vi.fn(async () => {
      throw new Error("disk on fire");
    });

    await expect(
      resolveAttachments([REFERENCE], "org-a", { storage: { read } }, BUDGET),
    ).rejects.toThrow("disk on fire");
  });

  it("stops reading as soon as the running total exceeds the budget", async () => {
    const read = vi.fn(async () => new Uint8Array(4000));

    const resolved = await resolveAttachments(
      [
        { ...REFERENCE, filename: "a.pdf" },
        { ...REFERENCE, filename: "b.pdf" },
        { ...REFERENCE, filename: "c.pdf" },
      ],
      "org-a",
      { storage: { read } },
      { maxBytes: 7000 },
    );

    expect(resolved).toBe("mail.too-large");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("hands each source the remaining budget", async () => {
    const read = vi.fn<MailAttachmentSource["read"]>(
      async () => new Uint8Array(4000),
    );

    await resolveAttachments(
      [
        { ...REFERENCE, filename: "a.pdf" },
        { ...REFERENCE, filename: "b.pdf" },
      ],
      "org-a",
      { storage: { read } },
      { maxBytes: 7000 },
    );

    expect(read.mock.calls.map((call) => call[2])).toEqual([
      { maxBytes: 7000 },
      { maxBytes: 3000 },
    ]);
  });

  it("subtracts in-memory bytes from the budget given to a source", async () => {
    const read = vi.fn(async () => new Uint8Array(10));

    await resolveAttachments(
      [
        {
          filename: "a.pdf",
          contentType: "application/pdf",
          content: new Uint8Array(600),
        },
        REFERENCE,
      ],
      "org-a",
      { storage: { read } },
      { maxBytes: 1000 },
    );

    expect(read).toHaveBeenCalledWith(REFERENCE, "org-a", { maxBytes: 400 });
  });

  it("returns mail.too-large when in-memory bytes alone exceed the budget and reads nothing", async () => {
    const read = vi.fn(async () => new Uint8Array(1));

    const resolved = await resolveAttachments(
      [
        {
          filename: "a.pdf",
          contentType: "application/pdf",
          content: new Uint8Array(1001),
        },
        REFERENCE,
      ],
      "org-a",
      { storage: { read } },
      { maxBytes: 1000 },
    );

    expect(resolved).toBe("mail.too-large");
    expect(read).not.toHaveBeenCalled();
  });

  it("returns mail.too-large when the source reports MailAttachmentTooLargeError", async () => {
    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      {
        storage: {
          read: async () => {
            throw new MailAttachmentTooLargeError();
          },
        },
      },
      BUDGET,
    );

    expect(resolved).toBe("mail.too-large");
  });

  it("accepts a total exactly at the budget", async () => {
    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      { storage: { read: async () => new Uint8Array(1000) } },
      BUDGET,
    );

    expect(Array.isArray(resolved)).toBe(true);
  });

  it("counts the actual bytes read even when the source checked a smaller size", async () => {
    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      { storage: { read: async () => new Uint8Array(2000) } },
      BUDGET,
    );

    expect(resolved).toBe("mail.too-large");
  });
});

describe("validateAttachments type edge cases", () => {
  it.each(["application/pdf", "image/png", "text/csv"])(
    "refuses a filename without a dot for %s",
    (contentType) => {
      expect(validateAttachments([file("invoice", contentType)])).toBe(
        "mail.attachment-type",
      );
    },
  );

  it("refuses a filename that ends in a dot", () => {
    expect(validateAttachments([file("invoice.", "application/pdf")])).toBe(
      "mail.attachment-type",
    );
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])(
    "refuses the inherited property name %s as a content type",
    (contentType) => {
      expect(validateAttachments([file("a.pdf", contentType)])).toBe(
        "mail.attachment-type",
      );
    },
  );
});

describe("isAttachmentShape", () => {
  const valid = {
    filename: "a.pdf",
    contentType: "application/pdf",
    content: new Uint8Array(1),
  };
  const reference = {
    filename: "a.pdf",
    contentType: "application/pdf",
    source: "storage",
    key: "orgs/org-a/a.pdf",
    organizationId: "org-a",
  };

  it("accepts in-memory bytes, a reference and a global reference", () => {
    expect(isAttachmentShape(valid)).toBe(true);
    expect(isAttachmentShape(reference)).toBe(true);
    expect(isAttachmentShape({ ...reference, organizationId: null })).toBe(
      true,
    );
  });

  it.each([
    ["a string", "a.pdf"],
    ["a number", 42],
    ["null", null],
    ["undefined", undefined],
    ["an empty object", {}],
    ["a missing filename", { ...valid, filename: undefined }],
    ["a numeric filename", { ...valid, filename: 5 }],
    ["a missing contentType", { ...valid, contentType: undefined }],
    ["a numeric contentType", { ...valid, contentType: 5 }],
    ["content that is an array", { ...valid, content: [1, 2, 3] }],
    ["content that is a string", { ...valid, content: "abc" }],
    ["a reference without source", { ...reference, source: undefined }],
    ["a reference with a numeric source", { ...reference, source: 3 }],
    ["a reference without key", { ...reference, key: undefined }],
    ["a reference with a numeric key", { ...reference, key: 3 }],
    [
      "a reference with a numeric organizationId",
      { ...reference, organizationId: 5 },
    ],
    [
      "a reference without organizationId",
      { ...reference, organizationId: undefined },
    ],
  ])("rejects %s", (_label, value) => {
    expect(isAttachmentShape(value)).toBe(false);
  });
});

describe("attachmentBudget", () => {
  it("subtracts the UTF-8 bytes of html and of text from the limit", () => {
    expect(
      attachmentBudget({ html: "h".repeat(10), text: "t".repeat(5) }, 100),
    ).toEqual({ maxBytes: 85 });
  });

  it("counts multibyte characters in html only", () => {
    expect(
      attachmentBudget({ html: "ą".repeat(10), text: "t".repeat(5) }, 100),
    ).toEqual({ maxBytes: 75 });
  });

  it("counts multibyte characters in text only", () => {
    expect(
      attachmentBudget({ html: "h".repeat(5), text: "ą".repeat(10) }, 100),
    ).toEqual({ maxBytes: 75 });
  });

  it("goes negative when html and text exceed the limit", () => {
    expect(
      attachmentBudget({ html: "h".repeat(60), text: "t".repeat(50) }, 100),
    ).toEqual({ maxBytes: -10 });
  });
});

describe("resolveAttachments zero and negative budgets", () => {
  const oneByte = {
    filename: "a.pdf",
    contentType: "application/pdf",
    content: new Uint8Array(1),
  };

  it("refuses a negative budget without reading any source", async () => {
    const read = vi.fn(async () => new Uint8Array(1));

    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      { storage: { read } },
      { maxBytes: -1 },
    );

    expect(resolved).toBe("mail.too-large");
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses a 1-byte in-memory attachment when no bytes are left", async () => {
    expect(
      await resolveAttachments([oneByte], "org-a", {}, { maxBytes: 0 }),
    ).toBe("mail.too-large");
  });

  it("refuses a 1-byte reference when no bytes are left", async () => {
    const resolved = await resolveAttachments(
      [REFERENCE],
      "org-a",
      { storage: { read: async () => new Uint8Array(1) } },
      { maxBytes: 0 },
    );

    expect(resolved).toBe("mail.too-large");
  });

  it("resolves an empty list when no bytes are left", async () => {
    expect(await resolveAttachments([], "org-a", {}, { maxBytes: 0 })).toEqual(
      [],
    );
  });

  it("accepts a 1-byte attachment when exactly 1 byte is left", async () => {
    expect(
      await resolveAttachments([oneByte], "org-a", {}, { maxBytes: 1 }),
    ).toEqual([oneByte]);
  });
});

describe("filename without a dot", () => {
  it.each([
    ["pdf", "application/pdf"],
    ["PNG", "image/png"],
    ["csv", "text/csv"],
  ])(
    "refuses %s whose whole name equals an allowed extension",
    (filename, contentType) => {
      expect(validateAttachments([file(filename, contentType)])).toBe(
        "mail.attachment-type",
      );
    },
  );
});

describe("toAttachmentReferences", () => {
  it("keeps references only, with exactly their five fields, and drops bytes", () => {
    const withExtra = { ...REFERENCE, extra: "x" };

    expect(
      toAttachmentReferences([
        file("a.pdf", "application/pdf"),
        withExtra as never,
      ]),
    ).toEqual([REFERENCE]);
  });
});

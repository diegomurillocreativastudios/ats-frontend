import { describe, expect, it } from "vitest"

import { PRIVACY_POLICY_CONTACT_EMAIL } from "@/lib/legal/privacy-policy"

describe("PRIVACY_POLICY_CONTACT_EMAIL", () => {
  it("usa el correo público de Creativa Studios", () => {
    expect(PRIVACY_POLICY_CONTACT_EMAIL).toBe("apptree@creativastudios.us")
  })
})

import { expect, test } from "@playwright/test";

const assetId = "64b000000000000000000021";
const assetScan = {
  asset: {
    id: assetId,
    name: "Infusion pump",
    category: "Monitoring",
    assetCode: "HMS-PUMP-01",
    serial: "SN-001",
    status: "ACTIVE",
    safetyState: "SAFE",
    locationId: { building: "Main", floor: "2", room: "Ward 4" },
  },
  safety: {
    doNotUse: true,
    message: "Do not use this equipment. Contact Biomedical Engineering.",
  },
  openWorkOrders: [],
};

test("nurse scans an asset and reports a breakdown", async ({ page }) => {
  await page.route("http://localhost:4000/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/auth/me")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            user: {
              id: "64b000000000000000000011",
              orgId: "64b000000000000000000001",
              role: "NURSE",
              name: "Ward Nurse",
              hospitalName: "Example Hospital",
            },
          },
        },
      });
    } else if (url.pathname.endsWith("/assets/" + assetId + "/scan")) {
      await route.fulfill({ json: { success: true, data: assetScan } });
    } else if (url.pathname.endsWith("/faults")) {
      await route.fulfill({
        status: 201,
        json: { success: true, data: { workOrder: { _id: "work-1" } } },
      });
    } else {
      await route.fulfill({
        status: 201,
        json: { success: true, data: { recorded: true } },
      });
    }
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Scan equipment" }),
  ).toBeVisible();
  await page.getByLabel("Asset ID or QR value").fill(`hems:asset:${assetId}`);
  await page.getByRole("button", { name: "Look up asset" }).click();
  await expect(page.getByText("DO NOT USE")).toBeVisible();
  await expect(page.getByText("Infusion pump")).toBeVisible();

  await page.getByLabel("Describe the fault").fill("Pump flow alarm persists");
  await page.getByRole("button", { name: "Submit fault report" }).click();
  await expect(page.getByText(/Fault reported/)).toBeVisible();
});

test("administrator registers an asset and opens its QR scan result", async ({ page }) => {
  let saved = false;
  const registeredAsset = {
    _id: assetId,
    id: assetId,
    name: "Infusion pump",
    assetCode: "HMS-PUMP-01",
    serial: "SN-001",
    model: "Model A",
    status: "ACTIVE",
    riskClass: "LIFE_SUPPORT",
    locationId: {
      _id: "64b000000000000000000041",
      building: "Main",
      department: "Radiology",
      location: "2nd Floor - Room 205",
    },
  };
  await page.route("http://localhost:4000/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/auth/me")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            user: {
              id: "64b000000000000000000010",
              orgId: "64b000000000000000000001",
              role: "ADMIN",
              name: "Biomedical Head",
              hospitalName: "Example Hospital",
            },
          },
        },
      });
    } else if (url.pathname.endsWith("/dashboard")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            metrics: {
              totalAssets: 0,
              availableAssets: 0,
              maintenanceAssets: 0,
              unsafeAssets: 0,
              openWorkOrders: 0,
              overdueWorkOrders: 0,
              awaitingVerification: 0,
              teamMembers: 1,
            },
            assets: [],
            workOrders: [],
          },
        },
      });
    } else if (url.pathname.endsWith("/notifications")) {
      await route.fulfill({ json: { success: true, data: { notifications: [] } } });
    } else if (
      url.pathname.endsWith("/assets") &&
      route.request().method() === "POST"
    ) {
      saved = true;
      await route.fulfill({
        status: 201,
        json: { success: true, data: { asset: registeredAsset } },
      });
    } else if (
      url.pathname.endsWith("/assets") &&
      route.request().method() === "GET"
    ) {
      await route.fulfill({
        json: { success: true, data: { assets: saved ? [registeredAsset] : [] } },
      });
    } else if (url.pathname.endsWith(`/assets/${assetId}/scan`)) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            ...assetScan,
            safety: { doNotUse: false, message: "Safe to use" },
          },
        },
      });
    } else {
      await route.fulfill({
        status: 201,
        json: { success: true, data: { recorded: true } },
      });
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Asset registration", exact: true }).click();
  await page.getByLabel("Asset name").fill("Infusion pump");
  await page.getByRole("textbox", { name: "Category" }).fill("Monitoring");
  await page.getByRole("textbox", { name: "Building" }).fill("Main");
  await page.getByRole("textbox", { name: "Department" }).fill("Radiology");
  await page.getByRole("textbox", { name: "Location" }).fill("2nd Floor - Room 205");
  await page.getByRole("button", { name: "Register asset" }).click();
  await page.getByRole("button", { name: "Added assets" }).click();
  await expect(page.getByText("HMS-PUMP-01")).toBeVisible();
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(page.getByText("Safe to use")).toBeVisible();
});

test("hospital registration collects details, creates its first admin, and logs in", async ({ page }) => {
  const hospitalDetails = {
    name: "Example City Hospital",
    registrationNumber: "REG-2026-01",
    registrationAuthority: "State Health Authority",
    hospitalType: "Multi-speciality",
    yearEstablished: null,
    numberOfBeds: null,
    officialEmail: "office@example.org",
    contactNumber: "+91 9876543210",
    address: "1 Hospital Road",
    city: "Example City",
    state: "Example State",
    pinCode: "123456",
  };
  let started = false;
  let completed = false;
  await page.route("http://localhost:4000/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/auth/me")) {
      await route.fulfill({ status: 401, json: { success: false, error: { message: "Authentication required" } } });
    } else if (url.pathname.endsWith("/dashboard")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            metrics: {
              totalAssets: 0,
              availableAssets: 0,
              maintenanceAssets: 0,
              unsafeAssets: 0,
              openWorkOrders: 0,
              overdueWorkOrders: 0,
              awaitingVerification: 0,
              teamMembers: 1,
            },
            assets: [],
            workOrders: [],
          },
        },
      });
    } else if (url.pathname.endsWith("/auth/register/start")) {
      started = true;
      await route.fulfill({
        status: 201,
        json: { success: true, data: { token: "r".repeat(43), expiresAt: new Date(Date.now() + 600_000).toISOString() } },
      });
    } else if (url.pathname.endsWith("/auth/register/resume")) {
      await route.fulfill({
        json: { success: true, data: { hospitalDetails, expiresAt: new Date(Date.now() + 600_000).toISOString() } },
      });
    } else if (url.pathname.endsWith("/auth/register/complete")) {
      completed = true;
      await route.fulfill({
        status: 201,
        json: {
          success: true,
          data: { user: { id: "64b000000000000000000010", orgId: "64b000000000000000000001", name: "First Admin", hospitalName: hospitalDetails.name, role: "ADMIN" } },
        },
      });
    } else {
      await route.fulfill({ json: { success: true, data: {} } });
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Register a hospital" }).click();
  await page.getByLabel("Hospital name").fill(hospitalDetails.name);
  await page.getByLabel("Hospital registration number").fill(hospitalDetails.registrationNumber);
  await page.getByLabel("Registration authority").fill(hospitalDetails.registrationAuthority);
  await page.getByLabel("Hospital type").fill(hospitalDetails.hospitalType);
  await page.getByLabel("Official email").fill(hospitalDetails.officialEmail);
  await page.getByLabel("Contact number").fill(hospitalDetails.contactNumber);
  await page.getByLabel("Address").fill(hospitalDetails.address);
  await page.getByLabel("City").fill(hospitalDetails.city);
  await page.getByLabel("State").fill(hospitalDetails.state);
  await page.getByLabel("PIN code").fill(hospitalDetails.pinCode);
  await page.getByRole("button", { name: "Continue to administrator" }).click();
  await expect(page.getByRole("heading", { name: "First administrator" })).toBeVisible();
  expect(started).toBe(true);
  await page.getByLabel("Administrator name").fill("First Admin");
  await page.getByLabel("Administrator email").fill("admin@example.org");
  await page.getByLabel("Password (12 or more characters)").fill("long-test-password");
  await page.getByRole("button", { name: "Create hospital and administrator" }).click();
  expect(completed).toBe(true);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("hems_pending_registration_token"))).toBeNull();
});

test("resumes a pending hospital registration after the page reloads", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("hems_pending_registration_token", "r".repeat(43)));
  await page.route("http://localhost:4000/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/auth/me")) {
      await route.fulfill({ status: 401, json: { success: false, error: { message: "Authentication required" } } });
    } else if (url.pathname.endsWith("/auth/register/resume")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            hospitalDetails: {
              name: "Resume Hospital",
              registrationNumber: "REG-1",
              registrationAuthority: "Authority",
              hospitalType: "Clinic",
              officialEmail: "office@example.org",
              contactNumber: "1234567890",
              address: "Main Street",
              city: "City",
              state: "State",
              pinCode: "123456",
            },
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          },
        },
      });
    } else {
      await route.fulfill({ json: { success: true, data: {} } });
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Register a hospital" }).click();
  await expect(page.getByRole("heading", { name: "First administrator" })).toBeVisible();
  await expect(page.getByText("Resume Hospital").first()).toBeVisible();
});

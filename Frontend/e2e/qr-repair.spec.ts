import { expect, test } from "@playwright/test";

const assetId = "64b000000000000000000021";
const assetScan = {
  asset: {
    id: assetId,
    name: "Infusion pump",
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
      floor: "2",
      room: "Ward 4",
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
            },
          },
        },
      });
    } else if (url.pathname.endsWith("/locations")) {
      await route.fulfill({
        json: {
          success: true,
          data: {
            locations: [
              {
                _id: "64b000000000000000000041",
                building: "Main",
                floor: "2",
                room: "Ward 4",
              },
            ],
          },
        },
      });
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
  await page.getByRole("button", { name: "Assets" }).click();
  await page.getByLabel("Asset name").fill("Infusion pump");
  await page.getByLabel("Location").click();
  await page.getByRole("option", { name: "Main · 2 · Ward 4" }).click();
  await page.getByRole("button", { name: "Register asset" }).click();
  await expect(page.getByText("HMS-PUMP-01")).toBeVisible();
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await expect(page.getByText("Safe to use")).toBeVisible();
});

import { connectDatabase, disconnectDatabase } from "../db/database.js";
import { Organisation } from "../models/organisation.js";
import { logger } from "../logger/logger.js";

async function createOrg() {
    const name = process.env.HOSPITAL_NAME?.trim();

    if(!name){
        throw new Error("Hospita Name is missing from .env");
    }

    await connectDatabase();
    const existingOrg = await Organisation.findOne({name});

    if(existingOrg){
        logger.info(
            {oganisationId: existingOrg._id},
            "Organisation already Exists. Skipping creation.",
        )
        return;
    }

    const organisation = await Organisation.create({name});

    logger.info(
        {
            organisationId: organisation._id,
            name: organisation.name
        },
        "Organisation Created Successfully",
    )


}

try {
  await createOrg();
} catch (error) {
  logger.error({ err: error }, 'Organisation initialization failed');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
import type { NextFunction, Request, Response } from 'express';
import { getAuthenticatedUser } from '../auth/service.js';
import {
  addonCreateSchema,
  addonUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  experienceAddonsSyncSchema,
  experienceCreateSchema,
  experienceFaqCreateSchema,
  experienceFaqUpdateSchema,
  experienceImageCreateSchema,
  experienceListQuerySchema,
  experienceUpdateSchema,
  packageCreateSchema,
  packageUpdateSchema,
  paginationQuerySchema,
  reorderIdsSchema,
} from './schemas.js';
import * as catalogueService from './service.js';
import { processAndSaveUpload } from './upload.js';

function paramId(req: Request, key = 'id'): string {
  return String(req.params[key] ?? '');
}

export async function uploadImageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const data = await processAndSaveUpload(actor, req.file);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listCategoriesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const query = paginationQuerySchema.parse(req.query);
    const data = await catalogueService.listCategories(actor, query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createCategoryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = categoryCreateSchema.parse(req.body);
    const data = await catalogueService.createCategory(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateCategoryHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = categoryUpdateSchema.parse(req.body);
    const data = await catalogueService.updateCategory(actor, paramId(req), input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reorderCategoriesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const { orderedIds } = reorderIdsSchema.parse(req.body);
    await catalogueService.reorderCategories(actor, orderedIds);
    res.json({ ok: true, data: { reordered: true } });
  } catch (err) {
    next(err);
  }
}

export async function listExperiencesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const query = experienceListQuerySchema.parse(req.query);
    const data = await catalogueService.listExperiences(actor, query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getExperienceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const data = await catalogueService.getExperienceDetail(actor, paramId(req));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createExperienceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = experienceCreateSchema.parse(req.body);
    const data = await catalogueService.createExperience(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateExperienceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = experienceUpdateSchema.parse(req.body);
    const data = await catalogueService.updateExperience(actor, paramId(req), input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function addImageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = experienceImageCreateSchema.parse(req.body);
    const data = await catalogueService.addExperienceImage(actor, paramId(req), input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reorderImagesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const { orderedIds } = reorderIdsSchema.parse(req.body);
    await catalogueService.reorderExperienceImages(actor, paramId(req), orderedIds);
    res.json({ ok: true, data: { reordered: true } });
  } catch (err) {
    next(err);
  }
}

export async function deleteImageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    await catalogueService.deleteExperienceImage(actor, paramId(req), paramId(req, 'imageId'));
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
}

export async function createFaqHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = experienceFaqCreateSchema.parse(req.body);
    const data = await catalogueService.createExperienceFaq(actor, paramId(req), input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateFaqHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = experienceFaqUpdateSchema.parse(req.body);
    const data = await catalogueService.updateExperienceFaq(
      actor,
      paramId(req),
      paramId(req, 'faqId'),
      input,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reorderFaqsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const { orderedIds } = reorderIdsSchema.parse(req.body);
    await catalogueService.reorderExperienceFaqs(actor, paramId(req), orderedIds);
    res.json({ ok: true, data: { reordered: true } });
  } catch (err) {
    next(err);
  }
}

export async function deleteFaqHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    await catalogueService.deleteExperienceFaq(actor, paramId(req), paramId(req, 'faqId'));
    res.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
}

export async function createPackageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = packageCreateSchema.parse(req.body);
    const data = await catalogueService.createPackage(actor, paramId(req), input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updatePackageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = packageUpdateSchema.parse(req.body);
    const data = await catalogueService.updatePackage(
      actor,
      paramId(req),
      paramId(req, 'packageId'),
      input,
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function reorderPackagesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const { orderedIds } = reorderIdsSchema.parse(req.body);
    await catalogueService.reorderPackages(actor, paramId(req), orderedIds);
    res.json({ ok: true, data: { reordered: true } });
  } catch (err) {
    next(err);
  }
}

export async function listAddonsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const query = paginationQuerySchema.parse(req.query);
    const data = await catalogueService.listAddons(actor, query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createAddonHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = addonCreateSchema.parse(req.body);
    const data = await catalogueService.createAddon(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateAddonHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = addonUpdateSchema.parse(req.body);
    const data = await catalogueService.updateAddon(actor, paramId(req), input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function syncExperienceAddonsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const { addonIds } = experienceAddonsSyncSchema.parse(req.body);
    const data = await catalogueService.syncExperienceAddons(actor, paramId(req), addonIds);
    res.json({ ok: true, data: { addonIds: data } });
  } catch (err) {
    next(err);
  }
}

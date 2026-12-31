// FILE: src/services/dpdp/application-trace-redaction-service.js
// What one application leaves in other collections: the AI's written score, interview
// details, and the take-home assignment. Numbers, dates and outcomes stay, because the
// employer's reports count them; free text and contact details about the person go.

import { col } from '../../Db/connection.js';
import { deleteSubmissionFilesForApplication } from '../admin/assignment-deletion-service.js';

/**
 * Safe to repeat. Takes the stored application, so its ids have the stored type.
 * Returns how many submitted files were deleted.
 */
export async function redactApplicationTraces(application, { actor } = {}) {
  const ofApplication = { companyId: application.companyId, applicationId: application._id };
  await (await col('resume_scores')).updateMany(ofApplication, {
    $set: { experienceFit: null, locationFit: null, noticePeriodFit: null, explanation: null },
  });
  await (await col('interviews')).updateMany(ofApplication, {
    $set: { phoneNumber: null, feedbackText: null, cancelReason: null },
  });

  const submissions = await col('assignment_submissions');
  const submissionIds = (await submissions.find(ofApplication, { projection: { _id: 1 } }).toArray()).map(({ _id }) => _id);
  if (submissionIds.length === 0) return 0;
  const { filesDeleted } = await deleteSubmissionFilesForApplication(application._id, {
    actorId: actor?.id ?? null, actorType: actor?.type ?? 'system',
  });
  await submissions.updateMany(ofApplication, {
    $set: { links: [], seekerNotesMarkdown: '', profileLinks: { githubUrl: null, linkedinUrl: null } },
  });
  await (await col('assignment_reviews')).updateMany(
    { companyId: application.companyId, assignmentSubmissionId: { $in: submissionIds } },
    { $set: { reviewNotesMarkdown: null } },
  );
  return filesDeleted;
}

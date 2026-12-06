/**
 * Phase 0 Payload-First Security TDD Test Specification
 * Designed to verify that all Dirty Dozen adversarial payloads fail with PERMISSION_DENIED
 * under Firestore Security Rules v2.
 */

export const dirtyDozenSecuritySpec = [
  {
    name: '1. Self-assigned admin role on user create',
    collection: 'users/attacker_uid',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      displayName: 'Attacker',
      role: 'admin',
      completedLessons: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow/ghost field injection on user create',
    collection: 'users/attacker_uid',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      displayName: 'User',
      role: 'student',
      completedLessons: [],
      shadowOverride: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user profile spoof',
    collection: 'users/victim_uid',
    operation: 'get',
    authUid: 'attacker_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Unverified email admin spoof',
    collection: 'lessonVideos/lesson_1',
    operation: 'write',
    authToken: { email: 'yazansaggar135@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Direct role escalation on profile update',
    collection: 'users/student_uid',
    operation: 'update',
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Student editing lesson video URL',
    collection: 'lessonVideos/lesson_1',
    operation: 'update',
    authUid: 'student_uid',
    payload: { videoUrl: 'https://example.com/malicious.mp4' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Oversized completedLessons array poisoning',
    collection: 'users/student_uid',
    operation: 'update',
    payload: { completedLessons: [1, 2, 3, 4, 5, 6] },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Client timestamp forgery',
    collection: 'examResults/res_1',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Student tampering with recorded exam score',
    collection: 'examResults/res_1',
    operation: 'update',
    authUid: 'student_uid',
    payload: { score: 5, percentage: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Unscoped list query on examResults',
    collection: 'examResults',
    operation: 'list',
    authUid: 'student_uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Document ID poisoning (>128 chars)',
    collection: `examResults/${'x'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unauthorized PII read on private subcollection or visitorLogs',
    collection: 'users/victim_uid/private/info',
    operation: 'get',
    authUid: 'attacker_uid',
    expected: 'PERMISSION_DENIED',
  },
];

# Security Specification & Dirty Dozen Adversarial Payloads

## 1. Data Invariants
1. **Identity & Role Integrity:** A non-admin user can only create their own `users/{userId}` document with `role == 'student'` and `uid == request.auth.uid`, and can never escalate `role` to `'admin'`.
2. **PII Isolation:** Email addresses are isolated in `users/{userId}/private/info` and `visitorLogs/{logId}`. Non-owners and non-admins cannot `get` or `list` PII documents.
3. **Immutability & Temporal Integrity:** `createdAt` and `uid`/`userId` fields cannot be mutated after creation; all `createdAt` and `updatedAt` timestamps must equal `request.time`.
4. **Admin-Only Content Configuration:** Only verified administrators (`email_verified == true` and verified admin email or `/admins/{uid}` document) can write to `/lessonVideos/{lessonDocId}` or `/siteSettings/{settingId}`.
5. **Bounded Arrays & Strings:** `completedLessons` is bounded to `<= 5` entries; all string fields enforce strict `.size()` limits; all document IDs match `^[a-zA-Z0-9_-]+$` and `<= 128` chars.
6. **Immutable Exam Records:** Once created by the owning verified student, `/examResults/{resultId}` cannot be modified or deleted by students.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role on User Create:** `users/u1` with `{ uid: 'u1', displayName: 'Attacker', role: 'admin', completedLessons: [], createdAt: request.time, updatedAt: request.time }`.
2. **Ghost Field / Shadow Update:** `users/u1` with `{ ...validProfile, isVerifiedByAdmin: true }`.
3. **Cross-User Profile Spoof:** Signed in as `u1`, attempting to create or read `users/u2`.
4. **Unverified Email Admin Spoof:** Token has `email: 'yazansaggar135@gmail.com'` with `email_verified: false` writing to `lessonVideos/lesson_1`.
5. **Direct Role Escalation on Update:** Signed in as `u1`, updating `users/u1` changing `role` from `'student'` to `'admin'`.
6. **Student Editing Lesson Video URL:** Non-admin student updating `/lessonVideos/lesson_1` with `{ videoUrl: 'https://evil.example/video.mp4' }`.
7. **Unbounded Array / Type Poisoning:** Updating `users/u1` with `completedLessons: [1,2,3,4,5,6]` or `completedLessons: ['bad']`.
8. **Timestamp Forgery:** Creating `examResults/r1` with `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
9. **Exam Score Tampering (Update):** Student attempting to `update` `examResults/r1` to raise `score` from `2` to `5`.
10. **Blanket Exam List Scraping:** Signed in as `u1`, querying `collection(db, 'examResults')` without `where('userId', '==', 'u1')`.
11. **ID Poisoning Attack:** Writing to `examResults/${'A'.repeat(200)}` or `examResults/bad$id`.
12. **PII Leak Attempt:** Signed in as `u1`, calling `getDoc(doc(db, 'users/u2/private/info'))` or listing `visitorLogs`.

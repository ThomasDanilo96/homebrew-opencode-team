---
name: tdd-workflow
description: Use test-driven development when a failing behavioral check helps prove a regression or when the task or project requires it.
---

# Test-driven development

Use the project's existing test runner and fixtures. Prove the changed
behavior through its normal entry point with a test that can fail for the
intended reason. Reuse an existing failing test if it already proves the
regression. Implement the smallest correct change, rerun the affected tests,
and refactor only where it improves the touched code.

The failing and passing test results are the RED and GREEN evidence. Do not
create a commit for either phase unless that exact checkpoint is explicitly
required and authorized by the task or project. An ordinary code change or a
request to use TDD does not authorize checkpoint commits.

Follow the project's required coverage and verification gates. Add test layers
only where they exercise a concrete risk; this workflow sets neither a coverage
threshold nor a mandatory unit/integration/E2E matrix.

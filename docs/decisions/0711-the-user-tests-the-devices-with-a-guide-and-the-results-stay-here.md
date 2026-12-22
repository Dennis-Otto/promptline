# The user tests the devices with a guide, and the results stay on their computer

- Status: accepted
- Date: 2026-12-22

## Context

Many functions for the X1, the C1 and the O1 were built on recordings and made-up answers, and carry the mark *Experimental*. Only a user with the devices can say what works. The checklist in the documentation asked them to read it beside the machine, to find each command by themselves, to draw the test designs and to write down what they saw. The mark then stayed for everybody until a release took it away, also for a user whose own device had shown that it works.

A device moves only after the user confirmed it ([decision 0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md)), and jobs stay in xTool Studio ([decision 0031](0031-promptline-complements-xtool-studio.md)). A guide must not weaken either.

## Options

1. **Keep the checklist in the documentation.** It costs nothing, but nobody works through it beside a machine, and what comes back is seldom enough to fix anything.
2. **A test that runs by itself.** Promptline would move the device, measure and compare. It is quick, but it moves devices without a question for each movement, and it can't see whether a cut is clean.
3. **A guide in the window.** The tests are data: their steps, what to look at, the command of each and what moves. The user runs each command, looks and answers.

## Decision

Option 3.

- **The tests are data in one place,** `src/shared/device-test-list.ts`, in both languages. A test in the test suite holds them to the window: each command exists, each command that moves a device is marked so, no step that cuts or prints runs a command, and every mark hangs on a test.
- **The guide runs the window's own calls.** It answers no question for the user and has no way of its own to a device. A step in which a device moves, cuts or prints says so first.
- **The designs are made by the tools of the chat,** each in a tab of its own, so that a test runs through the same code as a design of the user.
- **The answers are the user's.** The chat reads them with `read_device_tests` and can't give one.
- **The results stay on the computer,** in the data of the app beside the settings. Nothing is sent. The report leaves out serial numbers, addresses and tokens, as it is made to be pasted into an issue.
- **A mark goes by the results of this computer.** It goes where every test that hangs on it passed, and says so where one failed. For everybody else it stays, until a release takes it away in the code.

## Consequences

- A new function that is marked *Experimental* needs a test in the list: the test suite fails on a mark without one.
- What the user wrote down says where a function failed: the step, what Promptline said, and the version of the app and of the firmware. The C1 doesn't say its firmware, so its results lack it.
- The values of the test files for the blades of the C1 are careful guesses. The first tests decide them.
- The words of the tests are read beside a machine: short sentences, one thing to do in each. The test suite holds each sentence to 23 words.

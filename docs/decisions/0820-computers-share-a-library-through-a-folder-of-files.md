# The computers of a user share a library through a folder of files

- Status: accepted
- Date: 2026-12-27

## Context

A workshop with two computers had two libraries. The values that work for a plywood, a template or a price saved on one computer were unknown to the other, and copying them by hand ends with nobody knowing which one is right. Later parts, such as blanks, stock and orders, are of no use at all on one of two computers.

Promptline has no server and no account, and wants none: what a user makes stays with them. Most of those who work on two computers keep a folder the same on both already, with Nextcloud, OneDrive, Dropbox or iCloud. Such a service moves whole files, in any order, minutes or days late, and makes a copy under another name where two computers wrote the same file.

## Options

1. A server of Promptline. It would know the order of all changes, and it would be an account, a cost and a place where the data of others lies.
2. Put the data of the app itself into the synced folder. Two computers then write the same files while both run, the last one wins the whole file, and without the folder nothing works.
3. A database in one file. Services don't sync a file that is open, and a copy of a database can't be merged.
4. A folder with a small file for each entry, beside a whole copy on each computer, brought together by Promptline.

## Decision

Option 4.

- **One file for each entry,** with the time of its change and the times of the changes before it. Two computers that change different things never meet, and where they change the same thing, the times say whether the later one knew of the earlier.
- **The later change holds.** Where it didn't know of the other, that one is kept aside on the computer that had it, for the user to take back. Nobody is asked in the middle of the work, and nothing is lost without a trace. A merge field by field would make a material that nobody ever tested, such as the speed of one and the power of the other.
- **A deletion is a note, never a missing file.** A file that isn't there says nothing: the service may not have brought it yet. One that is there and can't be read, as another program holds it or only a part of it came, says nothing either, and nothing is written over it; only one that stays broken for an hour is written again.
- **What a computer had before it joined has no time.** Nobody knows when it was changed, so it counts as older than every change made since, also where the folder brings that only later.
- **Each computer works from its own copy.** Without the folder everything goes on, with the changes noted at the time when they were made.
- **What belongs to a computer stays there.** Only the settings of the workshop are shared, by a list in the code. A program to start, a key or an address never goes into the folder and is never taken from it.
- **A newer Promptline stays readable or is left alone.** An entry that this version can't read stays in the folder as it is, and a folder of a newer format is not touched.

## Consequences

The order of two changes comes from the clocks of the computers. Where one is wrong by minutes, the wrong one of two changes made within these minutes can hold; the other is kept aside then, as long as neither knew of the other. A change is always later than the version that it was made from, whatever the clock says.

What a new version of Promptline reads in another way than the one before, such as with a field more, counts as no change of the user: otherwise the computer that is updated last would win over what the others changed meanwhile.

A deleted entry leaves a small file for good. A library of thousands of entries is read file by file, a file that stayed the same only by its time and size.

Promptline can't tell whether the service has finished its work. *Compared on …* says how this computer and the folder stand, not how the folder of the other computer does.

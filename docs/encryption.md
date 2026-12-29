# Encrypting the wallet file

How a wallet file can be sealed with a password, what that protects, what it does not, and what to do when the password is lost.

## Where it stands

This is release 2.3 being built. The logic of the sealing is in the module `Crypt` ([scripts/core/wallet/crypt.js](../scripts/core/wallet/crypt.js)), checked by its own suite (`crypt`), and the tools in `tools/` refuse a sealed file with a sentence. The windows which switch it on, open a sealed file and change the password come in the next steps of the release, and until they do the page saves a plain file as it always did. What is said below of the page describes the finished release.

## What it protects, and what it does not

A sealed file is bytes which say nothing about the wallet: not the amounts, not the notes, not the key to the price service, which lies inside the file with the rest. That holds for the file on the disk, in a backup copy, in a folder which a cloud keeps (the Google Drive of release 2.4 will be one). What anyone can still see is that it is a sealed file, how big it is and when it was last changed.

It does not protect a computer which a malicious program has taken over, because the wallet is plain in the memory of the tab while it is open and the password is typed there; it does not protect against someone who looks at the screen; and it protects a weak password no better than the password is. The one weak link of the scheme is the password, never the cipher (see below). It does not reach back either: **a copy of the file made before the sealing stays plain**, whether it lies in a backup, in the history of a cloud folder or in a file `*.backup-*` which a tool made before. Delete the old ones after the first opening of the sealed file.

## Two things to know before switching it on

**A lost password and a lost recovery code are a lost file.** There is no reset and no one who can help: the app does not keep either of them anywhere, and a service which could open the file would be a service which could open yours. Keep the recovery code on paper, in another place than the file, and keep an unsealed copy until the sealed file has been opened once and shown to work.

**Changing the password does not change the key of the data.** The wallet is encrypted with one random key, made when the sealing is switched on, and the password only guards a copy of that key kept in the file. A change of the password puts the key under the new password; it does not encrypt the wallet again. Whoever knew the old password and has an old copy of the file can read that copy, and the new saves too, because they have the same key. When a password may have leaked, switch the sealing off and on again: that makes a new key and a new recovery code.

## The envelope

A sealed file is JSON, but it is no wallet: only the envelope can be read. The envelope is described once, at the top of [crypt.js](../scripts/core/wallet/crypt.js): the format, a version, the name of the cipher, two wrappers of the key of the data (one under the key made of the password, one under the key made of the recovery code), the `iv` of the data and the data. Each wrapper names its function and its cost, so a file is always read as it says, and a name, a version or a cost this version does not know is refused with its own sentence ("a newer version may have saved it"), not with garbage. The envelope is not the format of the wallet inside it: that stays what [format.md](format.md) says, and its number does not change.

One changed bit anywhere in the envelope, the wrappers included, is a refusal and never a wrong text: the header is authenticated with the data. A wrong password, a wrong code and a file changed in its data are one sentence ("wrong"), so that a guess learns nothing: the opening cannot tell which of them it is. What anyone can see without a password (not JSON, a letter outside base64, a field of a wrong length, a file cut off) is another sentence ("damaged": open a copy), and an envelope of a version or a kind this code does not know a third ("newer"). The envelope can be read before any password is asked for (`Crypt.check`: the same reading as the opening makes first, with the same least number of rounds, and nothing is derived), so a file of a version this code does not know is said so before anyone types a password. Every byte string of it is canonical base64: the one text which makes the bytes, so that two texts never stand for one file.

## The algorithms, and why

The wallet is encrypted with **AES-256-GCM**, a new random `iv` at every save and never the same one twice under one key. Before a save is handed to the file it is decrypted in memory and compared with the wallet; if it differs, nothing is written.

The password becomes a key with **PBKDF2 with HMAC-SHA-512**, 2 million rounds (a number written in each file, so that it can be raised later without breaking an old one). It was chosen to take about a second on a computer: measured on the machine this was written on, 0.6 s in Node and 0.8 to 1.0 s in a headless Edge; a phone takes more, some seconds. The least OWASP gives for this function is 220,000 rounds (Password Storage Cheat Sheet, read on 29 December 2026, [cheatsheetseries.owasp.org](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)); a file with fewer, or with more than 100 million, is not read. The recovery code is 160 random bits and needs no slow function: **HKDF with HMAC-SHA-512** turns it into its key. All of it is the browser's own WebCrypto: no library, no change to the page's policy.

PBKDF2 costs time, not memory, and that is its weak side: a graphics card guesses passwords for it cheaper than for Argon2id, the function which would be better. Argon2id needs a library, which the project does not take, and the envelope names its function, so it can be added later without breaking an old file. So the weakness is answered with the password: at least 16 characters, and the app offers a generated one, 20 letters of a 32-letter alphabet (100 bits of chance). Five or six random words, drawn by dice, are the other good way (65 to 78 bits). A password a person invents has far fewer bits than its length says, and the app cannot measure that, so it says so and counts only the length. It also refuses the obvious ones: one group repeated, a run of consecutive characters, the name of the file.

## "Post-quantum", honestly

A quantum computer breaks the exchange of keys with a stranger (RSA, the elliptic curves), which a page talking to a server uses. A file which has only a password has no such exchange, and a cipher with a 256-bit key stays strong: the best a quantum computer is known to do against it is to halve its strength, to about 128 bits. So the scheme above is the answer, and no part of it is new or exotic. What a quantum computer would speed up is the guessing of a password, in principle to about the square root of the number of guesses: a password needs about 80 bits of chance to keep a margin, and a generated one has 100. ML-KEM, the new standard of the exchange of keys, is not here: there is nothing to exchange, and browsers are only getting it. The envelope carries the names of its algorithms and a version, so that it can be added if a day comes when the file is shared with another key.

## The recovery code

It is 32 characters of an alphabet without the letters that look alike (I, L, O, U), in eight groups of four, and it is shown once, when the sealing is switched on. The window asks for the last two groups before it goes on: a code which was not copied is found out then and not in a year. It opens the file in place of the password, with spaces, dashes and capitals in any form (O is read as 0, I and L as 1), and it can prove who you are to change the password. The app keeps it nowhere. With it, a lost password is a nuisance: open with the code, then give the file a new password.

## In memory, and in the tools

After the file is opened, the key of the data stays in the memory of the tab as a WebCrypto key which cannot be exported, and the buffers which held the password, the code or the raw key are zeroed after use. JavaScript promises no more than that: copies the engine made on its own may stay in the memory until it is cleared. The password, the code and the key are not kept in the browser's storage, not put in an address, not logged, and not in any message.

The tools in `tools/` do not ask for a password: `import-xtb.cjs` and `fetch-prices.cjs` say in one sentence that the file is encrypted and has to be unsealed in the app first, end with code 1, and write nothing and copy nothing. A copy of a sealed file, whoever made it and whatever it is called (`*.backup-*` too), is the same sealed bytes and opens with the same password and code; a tool never makes one, because it refuses the file before it copies anything.

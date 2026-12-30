# Encrypting the wallet file

How a wallet file is encrypted with a password, how the page switches that on, opens such a file and changes its password, what it protects, what it does not, and what to do when the password is lost.

The page says *encrypting* a file; this document and the code say *sealing* it, and a sealed file is an encrypted one. The logic is the module `Crypt` ([scripts/core/wallet/crypt.js](../scripts/core/wallet/crypt.js)), checked by its own suite (`crypt`); the windows are `Password.jsx` (switching on, changing the password, switching off) and `Unlock.jsx` (asking for the password).

## Before you switch it on

**Keep an unencrypted copy of the file until the encrypted one has been opened once with the password and once with the recovery code.** Then delete the old copies. The window of switching it on says the same, and offers a plain copy to download.

**A lost password and a lost recovery code are a lost file.** There is no reset and no one who can help: the app does not keep either of them anywhere, and a service which could open the file would be a service which could open yours. Keep the recovery code on paper, in another place than the file.

**Changing the password does not change the key of the data.** The wallet is encrypted with one random key, made when the sealing is switched on, and the password only guards a copy of that key kept in the file. A change of the password puts the key under the new password; it does not encrypt the wallet again. Whoever knew the old password and has an old copy of the file can read that copy, and the new saves too, because they have the same key. When a password may have leaked, switch the sealing off and on again: that makes a new key and a new recovery code.

## What it protects, and what it does not

A sealed file is bytes which say nothing about the wallet: not the amounts, not the notes, not the key to the price service, which lies inside the file with the rest. That holds for the file on the disk, in a backup copy, in a folder which a cloud keeps. What anyone can still see is that it is a sealed file, how big it is and when it was last changed.

It does not protect a computer which a malicious program has taken over, because the wallet is plain in the memory of the tab while it is open and the password is typed there; it does not protect against someone who looks at the screen; and it protects a weak password no better than the password is. The one weak link of the scheme is the password, never the cipher (see below). It does not reach back either: **a copy of the file made before the sealing stays plain**, whether it lies in a backup, in the history of a cloud folder or in a file `*.backup-*` which a tool made before. Delete the old ones once the sealed file has been opened with the password and with the code.

## How you use it

### Switching it on

The panel **File password** stands in **Data & privacy**, after the one which tells how the app works.

1. Click **Encrypt the file with a password**. A window of three steps opens.
2. **Step 1.** Type a password twice, at least 16 characters, or click **Generate a password**: it puts a password of 20 random letters and digits, in four groups, in both fields and shows it, so that you can copy it into a password manager now. Click **Next**; the key is worked out, which takes about a second.
3. **Step 2.** The **recovery code**: eight groups of four characters, shown once and never again. Click **Copy** (the clipboard is emptied after a minute) or **Download as a text file**, and keep it away from the computer which holds the file. Click **Next**.
4. **Step 3.** Type the last two groups of the code back, which shows that it is written down; a wrong ending changes nothing, and **Back** shows the code again. Where the page writes into the file itself (Chrome and Edge on a computer), this step says that the file on this computer will be overwritten with an encrypted one, and **Download a plain copy, just in case** saves the wallet as it is now; clicking it is not required. Click **Encrypt**.
5. The window says that the file is encrypted and what to do next: open it once with the password and once with the recovery code, and when both work delete the unencrypted copies.

Nothing is changed before the last button. Closing the window at step 2 or 3 (the cross, Escape, **Cancel**) asks first, and nothing has been encrypted; the password and the code are forgotten. If the file cannot be written, the window says why, the file on the disk is as it was and the wallet is plain again. Where the page cannot write into the file (a phone, Firefox, Safari), the encrypted file is downloaded at once, and from then on that file is the right one: the old file stays where it was, plain, until you delete it. The example, a project which is not in a file yet (save it as a file first) and a browser without WebCrypto cannot be encrypted: the panel says which, and has no button.

### Opening an encrypted file

Every way of opening a file asks for the password: **Project → Open a project**, the button of the remembered file, the start of the page with a remembered file (the window stands over the empty page, before the app is drawn), and **Read from disk** in the banner which says that the file changed on the disk (a file whose key the page already holds opens without a question, even if its password was changed elsewhere; a file of another key asks).

A small window with the name of the file in its title has one field and the button **Open**. Enter opens; Escape or the cross gives up, and the wallet which was open stays. A wrong password is one sentence under the field, and the field is selected for another try. The link **I forgot the password, I have the recovery code** puts the field of the code in the place of the password's, and **I have the password** takes it back. A file of a newer version or a damaged one is refused before anyone is asked. A padlock beside the name of the file in the top bar says that it is encrypted. After a file was opened with the recovery code the page proposes a new password: the button in its message opens the window of the change with the code ticked.

An encrypted file is saved as a plain one is, after every change; each save, **Save as** and **Download a copy** give the encrypted file, never a plain copy of it.

### Changing the password, switching it off

With an encrypted file the panel has two buttons. **Change password** asks for the current password (tick **Use the recovery code instead** to give the code) and for the new password twice, and writes the file; the recovery code stays the same, and so does the key of the data (see above). **Turn encryption off** asks for the proof in the same way, says in one sentence that the file will be plain text again, and writes it so: anyone who gets it can read it. A wrong proof is refused beside its field; where the file cannot be written, the file and the wallet are as they were.

## The envelope

A sealed file is JSON, but it is no wallet: only the envelope can be read. The envelope is described once, at the top of [crypt.js](../scripts/core/wallet/crypt.js): the format, a version, the name of the cipher, two wrappers of the key of the data (one under the key made of the password, one under the key made of the recovery code), the `iv` of the data and the data. Each wrapper names its function, the one of the password its cost too, so a file is always read as it says, and a name, a version or a cost this version does not know is refused with its own sentence ("a newer version may have saved it"), not with garbage. The envelope is not the format of the wallet inside it: that stays what [format.md](format.md) says, and its number does not change.

One changed bit anywhere in the envelope, the wrappers included, is a refusal and never a wrong text: the header is authenticated with the data. A wrong password, a wrong code and a file changed in its data are one sentence ("wrong"), so that a guess learns nothing: the opening cannot tell which of them it is. What anyone can see without a password (not JSON, a letter outside base64, a field of a wrong length, a file cut off) is another sentence ("damaged": open a copy), and an envelope of a version or a kind this code does not know a third ("newer"). The envelope can be read before any password is asked for (`Crypt.check`: the same reading as the opening makes first, with the same least number of rounds, and nothing is derived), so a file of a version this code does not know is said so before anyone types a password. Every byte string of it is canonical base64: the one text which makes the bytes, so that two texts never stand for one file.

## The algorithms, and why

The wallet is encrypted with **AES-256-GCM**, a new random `iv` at every save and never the same one twice under one key. Before a save is handed to the file it is decrypted in memory and compared with the wallet; if it differs, nothing is written.

The password becomes a key with **PBKDF2 with HMAC-SHA-512**, 2 million rounds (a number written in each file, so that it can be raised later without breaking an old one). It was chosen to take about a second on a computer: measured on the machine this was written on, 0.6 s in Node and 0.8 to 1.0 s in a headless Edge; a phone takes more, some seconds. The least OWASP gives for this function is 220,000 rounds (Password Storage Cheat Sheet, read on 29 December 2026, [cheatsheetseries.owasp.org](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)); a file with fewer, or with more than 100 million, is not read. The recovery code is 160 random bits and needs no slow function: **HKDF with HMAC-SHA-512** turns it into its key. All of it is the browser's own WebCrypto: no library, no change to the page's policy.

PBKDF2 costs time, not memory, and that is its weak side: a graphics card guesses passwords for it cheaper than for Argon2id, the function which would be better. Argon2id needs a library, which the project does not take, and the envelope names its function, so it can be added later without breaking an old file. So the weakness is answered with the password: at least 16 characters, and the app offers a generated one, 20 characters of a 32-character alphabet, the digits and the letters but I, L, O and U (100 bits of chance). Five or six random words, drawn by dice, are the other good way (65 to 78 bits). A password a person invents has far fewer bits than its length says, and the app cannot measure that, so it says so and counts only the length. It also refuses the obvious ones: one group repeated, a run of consecutive characters, the name of the file.

## "Post-quantum", honestly

A quantum computer breaks the exchange of keys with a stranger (RSA, the elliptic curves), which a page talking to a server uses. A file which has only a password has no such exchange, and a cipher with a 256-bit key stays strong: the best a quantum computer is known to do against it is to halve its strength, to about 128 bits. So the scheme above is the answer, and no part of it is new or exotic. What a quantum computer would speed up is the guessing of a password, in principle to about the square root of the number of guesses: a password needs about 80 bits of chance to keep a margin, and a generated one has 100. ML-KEM, the new standard of the exchange of keys, is not here: there is nothing to exchange, and browsers are only getting it. The envelope carries the names of its algorithms and a version, so that it can be added if a day comes when the file is shared with another key.

## The recovery code

It is 32 characters of an alphabet without the letters that look alike (I, L, O, U), in eight groups of four, and it is shown once, when the sealing is switched on. The window asks for the last two groups before it goes on: a code which was not copied is found out then and not in a year. It opens the file in place of the password, with spaces, dashes and capitals in any form (O is read as 0, I and L as 1), and it can prove who you are to change the password. The app keeps it nowhere. With it, a lost password is a nuisance: open with the code, then give the file a new password.

## In memory, and in the tools

After the file is opened, the key of the data stays in the memory of the tab as a WebCrypto key which cannot be exported, and the buffers which held the password, the code or the raw key are zeroed after use. JavaScript promises no more than that: copies the engine made on its own may stay in the memory until it is cleared. The password, the code and the key are not kept in the browser's storage, not put in an address, not logged, and not in any message.

The tools in `tools/` do not ask for a password: `import-xtb.cjs` and `fetch-prices.cjs` say in one sentence that the file is encrypted and has to be unsealed in the app first, end with code 1, and write nothing and copy nothing. A copy of a sealed file, whoever made it and whatever it is called (`*.backup-*` too), is the same sealed bytes and opens with the same password and code; a tool never makes one, because it refuses the file before it copies anything.

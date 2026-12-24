# Retire a project

```text
/gsd-infrastructure-strategy --retire
```

It starts with a question: should this project end? It looks at real use, changes, cost, what the internet can reach, and who owns it. The answer can be to keep it, freeze it, hand it over or retire it.

If it ends, you get a plan in `.planning/RETIREMENT.md` with everything that belongs to the project and eight steps in order:

1. Announce it and name one person in charge.
2. Copy what must last, and restore the copy once.
3. Disable every deployment that points to it.
4. Turn it off without deleting, and wait for a full business cycle.
5. Remove the internet names **before** giving back any address.
6. Block the keys, on both sides.
7. Delete services, databases, addresses and accounts.
8. Archive the repository, cancel contracts, and look at the next bill.

**GSD deletes nothing.** You or the person in charge run each irreversible step. The plan never contains keys, and should not go to a public repository.

The order matters: a name that still points to an address you gave back sends your visitors to whoever gets it next.

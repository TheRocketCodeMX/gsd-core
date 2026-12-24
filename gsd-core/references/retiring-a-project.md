# Retiring a Project — closing it on purpose

Read by `/gsd:infrastructure-strategy --retire`. Projects end, but their servers, names, keys and copies of data stay on, and nobody updates them. Closing is a decision with an order. **In the wrong order it opens a door:** a name or a deployment that still points to an address you gave back hands visitors, code and keys to whoever gets that address next, even with a valid certificate.

**GSD deletes nothing.** It writes the plan and checks each step. The person in charge runs every irreversible step, and says yes to each one separately. A "yes" to the plan is not a "yes" to a deletion.

## 1. Should it end?

Before investing in its security or maintenance, and once a year for anything quiet, look at three facts and one person:

| Fact | How to see it | Careful |
|---|---|---|
| **Real use** | Requests, logins, jobs, writes to the database in the last 90 days | Health checks, bots and scanners are not use. A yearly process is quiet for eleven months |
| **Changes** | Commits and deployments | A finished product changes little and may be essential |
| **Cost and exposure** | The bill; what the internet can reach | Quiet and exposed is the worst combination |
| **Owner** | A name who answers | Nobody answers → find who pays the bill. Silence is not permission |

Four answers: **keep** (with an owner and a date to look again) · **freeze** (no changes, still patched) · **hand over** (to a named owner, with its keys changed) · **retire**. Record the answer and who gave it.

## 2. List everything that belongs to it

Code is the small part. Look for each row and write "none found, looked in …" where there is nothing:

deployed services and schedules · databases, files, queues · **internet names and every record that points to its addresses** · **deployments, pipelines and webhooks that send something to it** · keys and users it has in other systems, and those others have in it · systems that call it or read its data · backups and copies on people's machines · contracts, licences, paid services · personal data and how long the law says to keep it · alerts and dashboards.

Who depends on it is found by watching, not by asking: read its access logs over a full business cycle.

## 3. The order

1. **Announce** the date to users and dependent systems, and name one person in charge.
2. **Copy what must last** (data, files, code, configuration without its keys) to a place this project cannot delete. **Restore the copy once** and compare it. Write down until when it is kept, and who may read it.
3. **Stop changes:** archive the pipeline and disable **every deployment that points to it**, before touching the servers.
4. **Turn it off without deleting,** and wait: at least one business cycle. The site says where to go. Anything that breaks shows a dependency you missed, and turning it on again takes minutes.
5. **Remove the internet names, before giving back any address.** Then wait until the records have expired everywhere. Check from outside that no name answers with the old address.
6. **Block the keys:** the ones it used elsewhere and the ones others used here (order in `access-rules.md`). Check afterwards that nobody tried them.
7. **Delete:** services, then databases, then addresses, networks and the account. Protection against deletion is removed last, on purpose, by a person.
8. **Close:** archive the repository, with a first line saying that it is retired, since when, and where its data is. Cancel contracts. **Look at the next bill**: it is the proof that nothing was left on.

Steps 1 to 6 can be undone. **From step 7 on, they cannot:** ask again, naming exactly what disappears.

## 4. Record

`{PROJECT_DIR}/RETIREMENT.md`: the decision and who took it; the list of section 2 with where each thing was looked for; the eight steps with date, person and evidence; where the copy is, until when, and the date it was restored; what was left on purpose. It holds names and places, **never keys**, and never goes to a public repository.

## Scale

A prototype without users or data: steps 3, 5, 7 and 8, in an afternoon. With personal data or other systems depending on it, all eight.

## Traps, checked 2026-12-24 in the providers' documentation

- **A name that points to something you gave back** can be taken over ([Microsoft: dangling DNS](https://learn.microsoft.com/en-us/azure/security/fundamentals/subdomain-takeover)), and certificates are issued to whoever answers for the name ([Let's Encrypt challenges](https://letsencrypt.org/docs/challenge-types/)).
- **A released address returns to the pool** and somebody else may reserve it ([Google Cloud](https://docs.cloud.google.com/vpc/docs/reserve-static-external-ip-address)).
- **"30 days to recover" is not for everything:** in a Google Cloud project that was shut down, stored files may be deleted after 7 days, or at once without soft delete ([docs](https://docs.cloud.google.com/resource-manager/docs/delete-restore-projects)).
- **Deleting an AWS database deletes its automatic backups** unless you choose to keep them; manual snapshots stay ([docs](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_DeleteInstance.html)).
- **An archived GitHub repository is read-only and can be reopened** ([docs](https://docs.github.com/en/repositories/archiving-a-github-repository/archiving-repositories)). The page does not say what happens to its secrets and schedules: disable the workflows and remove the secrets yourself.

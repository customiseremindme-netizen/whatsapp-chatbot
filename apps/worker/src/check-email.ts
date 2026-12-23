import { smtp } from "./smtp";
/** Signs in to the mail server without sending anything. Used by install.sh. */
void smtp
  .verify()
  .then(() => console.log("Email account works."))
  .catch((error: { code?: string }) => {
    console.error(
      error.code === "EAUTH"
        ? "The mail server refused the email address or password. Run: sudo bash install.sh email"
        : `The mail server did not answer (${error.code ?? "unknown reason"}). Check the mail server and port. To change them run: sudo bash install.sh email`,
    );
    process.exitCode = 1;
  })
  .finally(() => smtp.close());

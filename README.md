# Harbor Desk

Harbor Desk is a small internal portal for Harbor & Co. This copy is release candidate 0.9.4.

## Try it

https://avirowsone.github.io/harbor-desk/

Sign in with the shared account on the sign-in page. Review Home, People, a person profile, Time off, and Payroll.

Write down anything that should be fixed before release: a title, the steps, what you expected, and what happened. Chrome or Edge on a laptop is the setup to use. Developer tools are fine.

## Run it locally

A static file server is required. Opening the folder directly will not load the app.

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173/

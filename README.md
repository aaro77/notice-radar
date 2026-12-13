# Notice Radar

**Live app: https://notice-radar.amplify.app/**

AWS CodeQuest, Track 2.

Deadlines and room changes get buried in group chats. A class representative (CR) pastes a
notice once, checks the extracted details and approves it. Students see it in their feed,
including what changed.

## Features
- Paste a notice and extract title, date, time, venue and group
- Only the CR can publish, using a secret CR code
- A person checks and edits the details before anything is published
- Feed filtered by class or club, sorted and coloured by urgency
- Change alerts showing old and new date, time and venue
- "Seen" button, so the CR knows who has read a notice
- Email reminder one day before the deadline (or 2 minutes after publishing if it is closer)

## Architecture

```mermaid
flowchart LR
    U[CR and students] --> A[AWS Amplify<br/>React website]
    U -->|requests from the browser| G[API Gateway<br/>HTTP API]
    G --> L[AWS Lambda<br/>Python]
    L --> D[(DynamoDB<br/>Notices)]
    L -->|book one-time reminder| S[EventBridge Scheduler]
    S -->|at reminder time| L
    L --> E[Amazon SES]
    E --> M[Email inbox]
```

## AWS services
| Service | Job |
|---|---|
| AWS Amplify Hosting | Serves the website |
| Amazon API Gateway | Public HTTP API |
| AWS Lambda | Extracts details, saves notices, sends reminders |
| Amazon DynamoDB | Stores notices and who has seen them |
| Amazon EventBridge Scheduler | Triggers each reminder once, at its time |
| Amazon SES | Sends the reminder email |

IAM roles give each part only the access it needs. The code can also call Amazon Bedrock, but
Bedrock was blocked on our account, so details are currently extracted with text rules.

## Tech stack
React 18, Vite, Tailwind CSS, lucide-react, Python 3.13 with boto3.

## Setup
All AWS resources are in `ap-south-1` (Mumbai).

1. **DynamoDB:** create table `Notices` with partition key `id` (String).
2. **Lambda:** create a Python 3.13 function `notice-radar-api`, paste
   `backend/lambda_function.py`, set the timeout to 30 seconds.
3. **SES:** verify an email address, then set the Lambda environment variable `REMINDER_EMAIL` to it. Also set CR_CODE to a secret code; without it, nobody can publish.
4. **IAM:** create role `notice-radar-scheduler`, trusted by `scheduler.amazonaws.com`, allowed to
   invoke the function.
5. **IAM:** allow the Lambda role `dynamodb:PutItem`, `dynamodb:Scan`, `dynamodb:DeleteItem`,
   `ses:SendEmail`, `scheduler:CreateSchedule` and `iam:PassRole` (for the scheduler role).
6. **API Gateway:** create an HTTP API with route `ANY /{proxy+}` to the function.
7. **Website:**
   ```bash
   cd frontend
   npm install
   echo "VITE_API_BASE_URL=<your API invoke URL>" > .env
   npm run build
   ```
8. **Amplify:** zip the contents of `frontend/dist` and deploy without Git.

## Current limits and next steps
- Publishing uses a shared CR code; there are no user accounts yet. Next: Amazon Cognito for CRs and students.
- Reminders go to one verified test address. Next: each student subscribes to their groups.
- Use made-up sample data only.

## AI tools used
Claude

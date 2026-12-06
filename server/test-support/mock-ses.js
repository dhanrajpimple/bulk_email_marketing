// Loaded only by child processes launched by the automated sending test.
import {registerHooks} from 'node:module';
import {appendFileSync} from 'node:fs';
if(!process.env.NODE_TEST_CONTEXT)throw Error('The SES test client must only run in the automated test runner.');
const mockURL=new URL('./mock-ses.js',import.meta.url).href;
registerHooks({resolve(specifier,context,nextResolve){return specifier==='@aws-sdk/client-sesv2'?{url:mockURL,shortCircuit:true}:nextResolve(specifier,context);}});
class Command{constructor(input){this.input=input;}}
export class GetAccountCommand extends Command{}
export class GetEmailIdentityCommand extends Command{}
export class CreateEmailIdentityCommand extends Command{}
export class SendEmailCommand extends Command{}
const attempts=new Map();
export class SESv2Client{
 async send(command){
  if(command instanceof GetAccountCommand)return {SendingEnabled:true,ProductionAccessEnabled:true,SendQuota:{Max24HourSend:1000,SentLast24Hours:0,MaxSendRate:50}};
  if(command instanceof GetEmailIdentityCommand)return {VerifiedForSendingStatus:true,DkimAttributes:{Tokens:['test-token']}};
  if(command instanceof CreateEmailIdentityCommand)return {};
  if(!(command instanceof SendEmailCommand))throw Error('Unexpected test SES command');
  const input=command.input,email=input.Destination.ToAddresses[0],attempt=(attempts.get(email)||0)+1;attempts.set(email,attempt);
  appendFileSync(process.env.DISPATCH_TEST_SES_LOG,JSON.stringify(input)+'\n');
  if(email==='failed@example.com')throw Object.assign(Error('Rejected test address'),{name:'MessageRejected',$metadata:{httpStatusCode:400}});
  if(email==='unknown@example.com')throw Object.assign(Error('Simulated uncertain response'),{name:'ServiceUnavailable',$metadata:{httpStatusCode:503}});
  if(email==='throttle@example.com'&&attempt===1)throw Object.assign(Error('Simulated throttling'),{name:'TooManyRequestsException',$metadata:{httpStatusCode:429}});
  return {MessageId:`test-${email}-${attempt}`};
 }
}

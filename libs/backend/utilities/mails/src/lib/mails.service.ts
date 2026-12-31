import { preproductionSmtp } from './preproduction-smtp';
import { DbConfigService } from '@be/db-config';
// import { MailerService } from '@nestjs-modules/mailer';
import type { AppEmailDomain } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nService } from 'nestjs-i18n';
import * as nodemailer from 'nodemailer';


 type emailData = {
    fromEmail: string;
    toEmail: string;
    subjectEmail: string;
    textEmail: string;
    htmlEmail: string
  }
  @Injectable()
  export class MailsService {
    constructor(
      private prisma: PrismaClientService,
      private configService: ConfigService,
      // private mailerService: MailerService,
      private dbConfigService: DbConfigService,
      private i18n: I18nService,
      ) {}

  /*
  *** Sending Email
  */

  async sendBillingNotification(email: string, company: string, message: string, id: string) {
    if (!/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(email)) throw new Error('Destinataire invalide');
    let smtp = preproductionSmtp();
    let user = 'billing@example.test';
    if (!smtp) {
      const [host,port,sender,pass] = await Promise.all(['EMAIL_HOST','EMAIL_PORT','EMAIL_NOREPLY_USER','EMAIL_NOREPLY_PWD'].map(key=>this.dbConfigService.searchConfigParam(key)));
      if (!host || !port || !sender || !pass) throw new Error('Configuration SMTP invalide');
      user = sender;
      smtp = nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,requireTLS:true,auth:{user,pass},connectionTimeout:15000,socketTimeout:30000});
    }
    return smtp.sendMail({
      from:user,to:{name:'',address:email},messageId:'<billing-'+id+'@'+user.split('@').pop()+'>',
      subject:'Risk-Mgt · Abonnements et licences',
      text:company+'\n\n'+message+'\n\nConsultez vos notifications dans Risk-Mgt.',
    });
  }

  async sendEmailToken(emailData: emailData): Promise<nodemailer.SentMessageInfo> {
    const capture=preproductionSmtp();
    const transporter=capture ?? nodemailer.createTransport({
      host:await this.dbConfigService.searchConfigParam('EMAIL_HOST'),
      port:Number(await this.dbConfigService.searchConfigParam('EMAIL_PORT')),
      auth:{
       user:await this.dbConfigService.searchConfigParam('EMAIL_NOREPLY_USER'),
       pass:await this.dbConfigService.searchConfigParam('EMAIL_NOREPLY_PWD')
      }
    });
    // Step 2: buildup the email
        const {fromEmail, toEmail, subjectEmail, textEmail, htmlEmail } = emailData
        console.log('📮 [SEND EMAIL TOKEN] Building mail details...');
        console.log('  - From:', fromEmail);
        console.log('  - To:', toEmail);
        console.log('  - Subject:', subjectEmail);

        // Email to send with defined transport object
        const mailDetails = {
           from: fromEmail, // Sender address // '"No reply" <project.1@localhost>'
           to: toEmail, // List of receivers
           subject: subjectEmail, // Subject line
           text: textEmail, // plain text body // `NestJS your token: ${token}.`
           html: htmlEmail // HTML body // html: `Hello <br> Please, use this token to confirm your login : ${token} <br>
        };

    // Step 3: Sending email
        console.log('📮 [SEND EMAIL TOKEN] Sending email...');
        try {
          const info = await transporter.sendMail(mailDetails);
          console.log('✅ [SEND EMAIL TOKEN] Success! Info:', info);
          console.log('📮 [SEND EMAIL TOKEN] Final result:', info);
          return info;
        } catch (error) {
          console.error('❌ [SEND EMAIL TOKEN] Error:', error);
          throw error;
        }
  }

  /*
  *** End Sending Email
  */

  /*
  ***    Email management utilities
  */
  // Compare password and verify passwor
  async verifyPwd( password: string | undefined , verifyPassword: string | undefined): Promise<boolean> {
    let answer = false
   answer = password === verifyPassword ?  true : false
   return answer
  }

  // Compare AppURL with domain of email
  async domainEmailVerification(email: string): Promise<boolean> {
    // Verify that the domain of the email is the accepted one (if this option is activeted)
    const compareAppUrl = await this.compareDomainOfEmailWithAllowed(email);
    // If yes verify the API of the email
    // If they do not correspond : reject the login or the registration
    return compareAppUrl;
  }

  // Email structure vérification
  async emailValidation(email: string ): Promise<boolean> {
    const expression = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    // Process with REGEX
    const okEmail: boolean = expression.test(email.toLowerCase());
    return okEmail;
  }

  /*
  *** Verify if the domain of the email is among one authorised within the DB
  */

    async compareDomainOfEmail(emailDomain: string, email: string){
      // Compare with received data (emailDomain and email)
      const res = email.split("@");
      const domain = res[1];
      if(emailDomain == domain){
          return true
      }
      return false
  }

    async compareDomainOfEmailWithAllowed(email: string): Promise<boolean> {
        // Compare with data fo the DB
        const res = email.split("@");
        const domain = res[1];
        return await this.isEmailDomainAccepted(domain);
    }

  // End Verify if the domain of the email is among one authorised within the DB

  // Email Allowed Domain Validation

    async findOneUniqueEmailDomain(
      where: { id: number } | { domain: string },
    ): Promise<AppEmailDomain | null> {
      const db = this.prisma.db;
      return (await db.orm.public.AppEmailDomain.where(where).first()) ?? null;
    }

    async isEmailDomainAccepted(domain: string): Promise<boolean> {
      // Verify the domain for the email is an accepted one
      let isAccepted = false;
      const result: AppEmailDomain | null = await this.findOneUniqueEmailDomain({ domain })
      if(result === null) {
        // Look within the .env file
        isAccepted = (this.configService.get<string>("APP_EMAIL_ALLOWED_DOMAIN") === domain);
        return isAccepted
      }
      isAccepted = result?.allowed  ? true : false;
      return isAccepted
    }
  /*
  *** Email Allowed Domain Validation - End
  */

  async emailValidationProcess(email: string , lang: string): Promise<boolean> {
    // Email validation against the strucure of the email and the domain (if doamin restriction active)
     // Verify the username email looks well as an email
    const goodEmail = await this.emailValidation(email);
    if (!goodEmail) {
      throw new HttpException(await this.i18n.translate("auths.EMAIL_NOT_VALID",{ lang: lang, }), 400);
    }
     // Verify the domain is accepted if the fonctionality is activeted
    const apiEmailActiveted = (await this.dbConfigService.searchConfigParam( "APP_EMAIL_LIMIT_DOMAIN" ) === "1");
    if(apiEmailActiveted ){
      const compareAppUrl = await this.compareDomainOfEmailWithAllowed(email);
      if(!compareAppUrl) {
        throw new HttpException(await this.i18n.translate("auths.EMAIL_BAD",{ lang: lang, }), 400);
      }
    }
    return true
  }


  async sendPasswordResetEmail(toEmail: string, token: string): Promise<void> {
    console.log('\n📧 [MAIL SERVICE] ===== sendPasswordResetEmail called =====');
    console.log('📧 [MAIL SERVICE] To:', toEmail);

    // Get client URL from DB config or env variable with no fallback
    let clientUrl = this.configService.get<string>('API_FRONTEND_URL');
    if (!clientUrl) {
      clientUrl = await this.dbConfigService.searchConfigParam("API_FRONTEND_URL");
    }
    // if (!clientUrl) {
    //   clientUrl = 'http://localhost:4000/auth/resetpwd'; // Fallback
    // }

    console.log('📧 [MAIL SERVICE] Client URL:', clientUrl);
    const resetUrl = `${clientUrl}/auth/resetpwd?token=${token}`;

    const subjectEmail = 'Password Reset Request';
    const textEmail = `You requested a password reset. Please use the following link to reset your password: ${resetUrl}`;
    const htmlEmail = `<p>You requested a password reset.</p><p>Please use the following link to reset your password:</p><a href="${resetUrl}">${resetUrl}</a>`;

    console.log('📧 [MAIL SERVICE] Getting email config from DB...');
    const fromEmail = await this.dbConfigService.searchConfigParam("EMAIL_NOREPLY_USER");
    console.log('📧 [MAIL SERVICE] From email:', fromEmail);

    const emailData: emailData = {
      fromEmail: fromEmail,
      toEmail: toEmail,
      subjectEmail: subjectEmail,
      textEmail: textEmail,
      htmlEmail: htmlEmail
    };

    console.log('📧 [MAIL SERVICE] Calling sendEmailToken...');
    try {
      const response = await this.sendEmailToken(emailData);
      console.log('✅ [MAIL SERVICE] Email sent! Response:', response);
    } catch (error) {
      console.error('❌ [MAIL SERVICE] Error sending email:', error);
      throw error;
    }
  }

  /*
  *** Not Used
  */
    // Example of sending a confirmation email
    // async sendUserConfirmation(user: User, token: string) {
    //   const url = `example.com/auth/confirm?token=${token}`;

    //   await this.mailerService.sendMail({
    //     to: user.email,
    //     // from: '"Support Team" <support@example.com>', // override default from
    //     subject: 'Welcome to Nice App! Confirm your Email',
    //     template: './confirmation', // `.hbs` extension is appended automatically
    //     context: { // ✏️ filling curly brackets with content
    //       name: user.lastName + " " + user.firstName,
    //       url,
    //     },
    //   });
    // }
}

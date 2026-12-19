import { PartialType } from "@nestjs/swagger";
import { SignInDto } from "../sign-in.dto/sign-in.dto";

export class UpdateSignInDto extends PartialType(SignInDto) {}

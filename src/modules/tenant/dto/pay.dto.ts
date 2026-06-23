import { IsNotEmpty, IsNumber, IsString, Matches, Min } from 'class-validator';

export class PayDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:\+?254|0)\d{9}$/, {
    message: 'phoneNumber must be a valid Kenyan phone number (e.g. +254712345678 or 0712345678)',
  })
  phoneNumber: string;

  @IsNumber()
  @Min(1)
  amount: number;
}

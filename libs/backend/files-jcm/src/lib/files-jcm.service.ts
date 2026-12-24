
import { DbConfigService } from '@be/db-config';
import { File, Prisma } from '@db/prisma';
import {
  createData,
  isUniqueViolation,
  uniqueWhere,
  PrismaClientService,
  updateInTransaction,
  updateRow,
} from '@db/prisma-client';
import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fse from 'fs-extra';
import { I18nService } from 'nestjs-i18n';
import * as path from 'path';
import sharp from 'sharp';
import { URL } from 'url';
import { promisify } from 'util';
// import { UtilitiesService } from '../utilities/utilities.service';

const readFileAsyc = promisify(fse.readFile);

function fileDto(row: Omit<File, 'tags'> & { tags: readonly (string | null)[] | null }): File {
  return { ...row, tags: row.tags && [...row.tags] };
}

@Injectable()
export class FilesJcmService {

  private readonly sizes: string[];
  static destinationFilePath: any;
  constructor(
    private prisma: PrismaClientService,
    private dbConfigService: DbConfigService,
    private i18n: I18nService,
    private configService: ConfigService
  ) {
    // this.sizes = ['25X25', '50X50', '100X100', '200X200', '400X400', '900X900'];
    this.sizes = process.env['IMAGES_SIZING']?.split(",") ?? ['25X25', '50X50', '100X100', '200X200', '400X400', '900X900'];
  }




  async deleteOneFile(fileName: string, lang: string): Promise<any> {
      // Delete one file from the diskstorage
      const response = null;
      // Seach for the location
      const storagePath = process.env['FILES_STORAGE_DEST'];
      const fullPath = storagePath+path.sep+fileName;
      const isExist = await fse.stat(fullPath);
      if(!isExist){
        throw new HttpException(await this.i18n.translate("files.FILE_EXIST_NO",{ lang: lang, }), 400);
      }
      await fse.unlink(fullPath,(err) => {
        if (err) {
          console.error(err)
          throw new HttpException(this.i18n.translate("files.FILE_NOT_DELETED",{ lang: lang, }), 400);
      }})
      //  Delete the image within the DB
      await this.deleteOneFileInDB(fileName);
      const result  = "File deleted: "+fileName
      return result;
    }

    async deleteOneImage(fileName: string, lang: string): Promise<any> {
        // Delete one image from the diskstorage
        const response = null;
        // Search for the location
        const storagePath = process.env['IMAGES_STORAGE_DEST'];
        const fullPath = storagePath+path.sep+fileName;
        const isExist = await fse.stat(fullPath);
        if(!isExist){
          throw new HttpException(await this.i18n.translate("files.FILE_EXIST_NO",{ lang: lang, }), 400);
        }
        await fse.unlink(fullPath,(err) => {
          if (err) {
            console.error(err)
            throw new HttpException(this.i18n.translate("files.FILE_NOT_DELETED",{ lang: lang, }), 400);
        }})
        //  Delete the image within the DB
        await this.deleteOneFileInDB(fileName);
        const result  = "Image deleted: "+fileName
        // Delete sized images
        await this.deleteSizedImages(fileName);
        return result;
      }

    async verifyOrCreateOneFolder(directoryToFix: string, lang: string): Promise<boolean> {
      // Verify that a folder exist, and if not create it (if the path is correct)
      try {
        await fse.ensureDir(directoryToFix)
        return true
      } catch (err) {
        console.error(err)
        throw new HttpException(this.i18n.translate("files.FILE_BAD_DIRECTORY",{ lang: lang, }), 400);
      }
    }

    async saveSizedImages (file: { mimetype: { split: (arg0: string) => [any, any]; }; path: string | number | Buffer | URL; filename: string; }): Promise<void> {
      // Resize images to specific sizes :
      // '25X25', '50X50', '100X100', '200X200', '400X400', '900X900'
      const lang = "en";
      const [, ext] = file.mimetype.split('/');
      const pathSep = path.sep;
      const storagePath = process.env['IMAGES_STORAGE_DEST'];
      if (['jpeg', 'jpg', 'png', 'tiff'].includes(ext)) {
        await this.sizes.forEach((s: string) => {
          // test if folder exist and if not create it
          this.verifyOrCreateOneFolder(`${storagePath}${pathSep}${s}`, lang);
          // const isExist = fse.exists(`${storagePath}${pathSep}${s}`);
          // if (!isExist) { fse.mkdir(`${storagePath}${pathSep}${s}`); }
          const [size] = s.split('X');
          readFileAsyc(file.path)
            .then((b: Buffer) => {
              return sharp(b)
                .resize(+size)
                .toFile(
                  // `${__dirname}/../uploadedimages/${s}/${file.fileName}`,
                  `${storagePath}${pathSep}${s}${pathSep}${file.filename}`,
                );
            })
            .then(console.log)
            .catch(console.error);
        });
      }
    }

    async deleteSizedImages (fileName: string): Promise<void> {
      // Delete sized images if they exist
      for (const size of this.sizes) {
        // Size format is ex 25X25
        const storagePath = process.env['IMAGES_STORAGE_DEST'];
        const fullPathDest = storagePath+path.sep+size+path.sep+fileName;
console.log("path to delete : ", fullPathDest)
        try {
          await fse.access(fullPathDest);
          await fse.unlink(fullPathDest);
        } catch {
          // Ignore missing files
        }
      }
    }

    async resizeImage (fileName: string, widthxheight: string ): Promise<string> {
      // Resize images to any sizes with yyyXzzz: ex 2500X200
      // width x height
      // Name of the resized fimage : fileName-widthxheight.ext
      const lang = "en";
      const size = widthxheight.split('X');
      const fileSplit = fileName.split('.');
      const pathSep = path.sep;
      const storagePath = process.env['IMAGES_TEMP_STORAGE_DEST'];
      const fullPath = `${storagePath}${pathSep}${fileSplit[0]}-${widthxheight}.${fileSplit[1]}`
      // test if folder where to store the new file exist and if not create it
      const testfolder = await this.verifyOrCreateOneFolder(`${storagePath}`, lang);
      console.log(testfolder)
      // verify first that the file does'not exist, if exist delete it
      const isExist = await fse.stat(fullPath);
      if (isExist) { await fse.unlink(fullPath); };
      // Limit resizing to somme extensions
      if (['jpeg', 'jpg', 'png', 'tiff'].includes(fileSplit[1])) {
        /*
        * output.png is a yyy pixels wide and zzz pixels high image
        * containing a nearest-neighbour scaled version
        * contained within the north-east corner of a semi-transparent white canvas
        */
       // Get the file from the storage place
        const originStoragePath = process.env['IMAGES_STORAGE_DEST'];
        const pathToOriginalFile = `${originStoragePath}${pathSep}${fileName}`
        // Create the file and store it
        await readFileAsyc(pathToOriginalFile)
          .then((b: Buffer) => {
            return sharp(b)
              .resize(+size[0], +size[1], {
                kernel: sharp.kernel.nearest,
                fit: 'contain',
                position: 'right top',
                background: { r: 255, g: 255, b: 255, alpha: 0.5 }
              })
              .toFile(
                `${storagePath}${pathSep}${fileSplit[0]}-${widthxheight}.${fileSplit[1]}`,
              );
          })
          .then(console.log)
          .catch(console.error);
        const newFileName = `${fileSplit[0]}-${widthxheight}.${fileSplit[1]}`;
        console.log(newFileName)
        return newFileName
      }

      throw new HttpException(
        this.i18n.translate('files.FILE_EXTENSION_NO', { lang }),
        400,
      );
    }

    async deleteOneFolder(pathToDelete: string): Promise<any>{
        const result = await fse.remove(pathToDelete);
        console.log("delete one folder: ", result)
      return result
    }
    /*
    * Not used for now
    */

    async destinationFilePath(): Promise<string>{
      // Path of the files storage directory
      const destinationFiles = await this.dbConfigService.searchConfigParam( "FILES_STORAGE_DEST" );
      return destinationFiles
    };

    async destinationImagePath(): Promise<string>{
      const destinationImages = await this.dbConfigService.searchConfigParam( "IMAGES_STORAGE_DEST" );
      return destinationImages
    };

    async illegalFileNameCharacterReplace(fileName: string) {
      // WithDraw and replace illegal characters in file name and replace it with _
      // filename = filename.replace(/[/\\?%*:|"<>]/g, '-');
      return fileName.replace(/[/\\?%*:|"<>]/g, '_');
    }

    async parsePath(pathToParse: string, lang: string): Promise<object> {
      //  TOBETESTED
      // From a path to the parts of the path:
      // Returns: { root: '/', dir: '/home/user/dir', base: 'file.txt', ext: '.txt', name: 'file' }
      try {
        const result = await path.parse(pathToParse);
        return result
      } catch (err) {
        console.error(err)
        throw new HttpException(this.i18n.translate("files.FILE_PARSE_ERROR",{ lang: lang, }), 400);
      }
    }

    async renameOneFile(pathToFile: string, oldFileNameWithExt: string, newFileNameWithExt: string, lang: string): Promise<boolean> {
      //  TOBETESTED
      // Rename a file (with its extension)
      const fullPathOld = pathToFile+path.sep+oldFileNameWithExt;
      const fullPathNew = pathToFile+path.sep+newFileNameWithExt;
      try {
        await fse.rename(fullPathOld, fullPathNew)
        return true
      } catch (err) {
        console.error(err)
        throw new HttpException(this.i18n.translate("files.FILE_NOT_RENAMED",{ lang: lang, }), 400);
      }
    }

    async copyFiles (fromPath: string, toPath: string, fileNameWithExt: string, lang: string): Promise<boolean> {
      //  TOBETESTED
      // Copy one file from one place to the other
      const fullPathFrom = fromPath+path.sep+fileNameWithExt;
      const fullPathTo = toPath+path.sep+fileNameWithExt;
      try {
        await fse.copy(fullPathFrom, fullPathTo)
        // await fse.copy('/tmp/myfile', '/tmp/mynewfile')
        return true
      } catch (err) {
        console.error(err)
        throw new HttpException(this.i18n.translate("files.FILE_NOT_COPIED",{ lang: lang, }), 400);
      }
    }

    /*
    * CRUD part for the file mgt in DB
    */

    async createOneFileInDB(response: { originalName?: string; fileName?: string; typeFile: string; size: number; originalname?: string; filename?: string; ownerId: string; }){
      // Create the record in DB
      const data: Prisma.FileCreateInput = {
        filename: response.fileName ?? response.filename ?? '',
        originalName: response.originalName ?? response.originalname ?? '',
        mimeType: response.typeFile,
        fileSize: response.size,
        owner: {
          connect: { id: response.ownerId }
        }
      };
      return await this.createOneFileRecord(data);
    }

    async deleteOneFileInDB(storageName: string) {
      const softDelete = this.configService.get<number>("ENABLE_SOFT_DELETE") === 1
      if(softDelete) {
        // Soft delete
        const where = { storageName : storageName };
        const data = { isDeleted: 1, isDeletedDT: new Date() }
        const params = { where, data }
        return await this.updateOneFile(params)
      } else {
        // Hard delete
        const where = { storageName: storageName };
        return await this.deleteOneFileRecord(where);
      }
    }

    async createOneFileRecord(data: Prisma.FileCreateInput): Promise<File> {
      return fileDto(await this.prisma.db.orm.public.File.create(createData('File', data)));
    }

    async findUniqueFile(where: Prisma.FileWhereUniqueInput): Promise<File | null> {
      const row = await this.prisma.db.orm.public.File.where(uniqueWhere('File', where)).first();
      return row && fileDto(row);
    }

    async updateOneFile(params: {
      where: Prisma.FileWhereUniqueInput;
      data: Prisma.FileUpdateInput;
    }): Promise<File> {
      const { where, data } = params;
      return fileDto(await updateRow(this.prisma.db, 'File', where, data,
        (query, values) => query.updateFirst(values),
      ));
    }

    async deleteOneFileRecord(where: Prisma.FileWhereUniqueInput): Promise<File> {
      const deleted = await this.prisma.db.orm.public.File.where(uniqueWhere('File', where)).deleteFirst();
      if (!deleted) throw new NotFoundException('File not found');
      return fileDto(deleted);
    }

    async createOrUpdateFile({ where, create, update }: Prisma.FileUpsertArgs): Promise<File> {
      // DTOs may include extra predicates, nested writes or arithmetic, beyond a scalar ON CONFLICT.
      const db = this.prisma.db;
      let inserting = false;
      try {
        const row = await db.transaction((tx) => updateInTransaction(tx, 'File', where, update,
          (query, values) => query.updateFirst(values),
          () => {
            inserting = true;
            return tx.orm.public.File.create(createData('File', create));
          },
        ));
        return fileDto(row);
      } catch (error) {
        if (!inserting || !isUniqueViolation(error)) throw error;
        // A concurrent insert may have won. Retry only the update, with the original predicates.
        const row = await db.transaction((tx) => updateInTransaction(tx, 'File', where, update,
          (query, values) => query.updateFirst(values),
          async () => { throw error; },
        ));
        return fileDto(row);
      }
    }
}

import { json2csv } from 'json-2-csv';
import logger from '../configs/logger.config';
import User from '../db/models/user.model';
import { FindUserByNameDto } from '../dtos/user.dto';
import { UpdateUserDto } from '../dtos/userProfile.dto';
import UserRepository from '../repository/user.repository';
import {  InternalServerError, NotFoundError, UnauthorizedError } from '../utils/errors/app.error';


class UserService {
    private userRepository: UserRepository;

    constructor(userRepository: UserRepository,) {
        
        this.userRepository = userRepository;
    }

    async findByNameService(data: FindUserByNameDto){
        try{
            const limit = Number.isNaN(data.limit) ? 10 : Number(data.limit);
            const page = Number.isNaN(data.page) ? 1 : Number(data.page);
            const offset = (page - 1) * limit;
            
            const users =await this.userRepository.findByName(data.fullName, limit, offset);
            return users ;
        }catch (error){
            logger.error('Something went wrong ', {error});
            throw new InternalServerError('Error while searching by full name ');
        }
    }

    async findByEmailService(email: string){
        try{
            const user = await this.userRepository.findByEmailWithoutPassword(email);
            return user ;
        }catch(error){
            logger.error('Something went wrong ', {error});
            throw new InternalServerError('Error while searching by email ');
        }
    }


    async findAllCandidatesService({userId, page, limit, details}:{userId: number, page: number, limit: number, details: string}) {
        try {
            const userRoles = await this.userRepository.getUserRolesById(userId);
        
            const roleNames = userRoles.roles?.map((role) => role.name);
            if(!roleNames) {
                throw new NotFoundError('No roles found ');
            }
                
            if(!roleNames.includes('admin')){
                throw new UnauthorizedError('Not an admin');
            }

            const offset = (page - 1) * limit;


            const { rows: records, count: totalCount } = await this.userRepository.findAllCandidates({limit, offset, details});
            const totalPages = Math.ceil(totalCount / limit);

            return {
                records: records,
                pagination: {
                    totalCount,
                    totalPages,
                    currentPage: page,
                    limit,
                },
            };
        } catch (error) {
            logger.error(error);
            throw new InternalServerError('Error while creating user '); 
        }
    }

    async findByIdService(id: number) {
        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError('User not found');
        }
        return user;
    }

    async updateByIdService(userUpdateData: UpdateUserDto){
        const {id, ...data} = userUpdateData;
        return await this.userRepository.updateById(id, data);
    }

    async deleteById() {}

    async softDeleteService(id: number) {
        return await this.userRepository.softDelete(id);
    }

    async getAllCandidatesForCSVService({ userId, details }: { userId: number, details: string }) {
        try {
            const userRoles = await this.userRepository.getUserRolesById(userId);

            const roleNames = userRoles.roles?.map(r => r.name);
            if (!roleNames) throw new NotFoundError('No roles found');
            if (!roleNames.includes('admin'))
                throw new UnauthorizedError('Not an admin');

            const raw = await this.userRepository.findAllCandidatesForCSV({details});

            const records = raw.map((c) => {
                return c.get({ plain: true }) as User;
            });

            if(details == 'Student'){
                const csv = json2csv(records, { keys: [ 'fullName', 'email', 'phoneNo', 'graduationYear','profile.domain'], fieldTitleMap: { 'profile.domain': 'domain'} }, );
                return csv;
            }else{
                const csv = json2csv(records, { keys: [ 'fullName', 'email', 'phoneNo', 'graduationYear', 'profile.currentCtc', 'profile.currentCompany', 'profile.domain'], fieldTitleMap: {'profile.currentCtc': 'currentCtc', 'profile.currentCompany': 'currentCompany', 'profile.domain': 'domain'} });
                return csv;
            }

        } catch (error) {
            logger.error(error);
    
            if (error instanceof UnauthorizedError) throw error;

            throw new InternalServerError('Error while creating CSV');
        }
    }
}
export default UserService;
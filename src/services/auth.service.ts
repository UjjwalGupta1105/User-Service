import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import logger from '../configs/logger.config';
import sequelize from '../db/models/sequelize';
import { LoginUserDto, RegisterUserDto } from '../dtos/user.dto';
import RoleRepository from '../repository/role.repository';
import UserRepository from '../repository/user.repository';
import UserProfileRepository from '../repository/userProfile.repository';
import UserRoleRepository from '../repository/userRole.repository';
import { checkPassword, createToken, verifyToken } from '../utils/auth/auth';
import { BadRequestError, InternalServerError, NotFoundError, UnauthorizedError } from '../utils/errors/app.error';


class AuthService {
    private userRepository: UserRepository;
    private userProfileRepository : UserProfileRepository;
    private roleRepository: RoleRepository;
    private userRoleRepository: UserRoleRepository;

    constructor(userRepository: UserRepository, userProfileRepository: UserProfileRepository, roleRepository: RoleRepository, userRoleRepository: UserRoleRepository) {
        this.userRepository = userRepository;
        this.userProfileRepository = userProfileRepository;
        this.roleRepository = roleRepository;
        this.userRoleRepository = userRoleRepository;
    }

    async createService(userData: RegisterUserDto) { 
        try {
            const checkUser = await this.userRepository.findByEmail(userData.email);
            if (checkUser) {
                 throw new BadRequestError('User already registered');
            }
            const roles = await this.roleRepository.getRoles('jobseeker');
            const roleId = roles[0].id ;

            const { currentCtc, currentCompany, details, domain } = userData;
            const transaction = await sequelize.transaction();
            try {
                const newUser = await this.userRepository.create(userData, transaction);
                await this.userProfileRepository.create({ userId: newUser.id, currentCtc, currentCompany, details, domain}, transaction);
                await this.userRoleRepository.createUserRole({userId: newUser.id, roleId: roleId, transaction});
                await transaction.commit();

                const jwtToken = createToken({id: newUser.id, email: newUser.email});

                return jwtToken ;

            } catch (error){
                await transaction.rollback();
                logger.error('Something went wrong ', {error});
                throw new InternalServerError('Error while creating user ');
            }
        } catch (error) {
            logger.error(error);
            if(error instanceof BadRequestError) {
                throw error ;
            }
            throw new InternalServerError('Error While Creating User ');
        }
    }

    async loginService(userData: LoginUserDto){
        try {
            const checkUser = await this.userRepository.findByEmail(userData.email);

            if (!checkUser) {
                throw new NotFoundError('User not found');
            }
            
            const verified = await checkPassword(userData.password , checkUser.password);

            if(!verified) {
                throw new BadRequestError('Incorrect password');
            }

            const jwtToken = createToken({id: checkUser.id, email: checkUser.email});
            return jwtToken;

        } catch (error) {
            logger.error(error);
            throw new InternalServerError('Error while logging in');
        }
    }

     isAuthenticated(authToken: string){
        try {
            const decoded = verifyToken(authToken as string);
            return decoded;
            
        } catch (error) {
            if (error instanceof TokenExpiredError) {
                return new UnauthorizedError('Session expired. Please login again.');
            } else if (error instanceof JsonWebTokenError) {
                throw new UnauthorizedError('Invalid token');
            } else {
                throw new UnauthorizedError('Verification of token failed');
            }
      
        }
    }
}
export default AuthService;
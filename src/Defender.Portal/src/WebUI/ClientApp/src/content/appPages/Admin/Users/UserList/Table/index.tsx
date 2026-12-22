import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  Divider,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Typography,
} from "@mui/material";

import InfoIcon from "@mui/icons-material/Info";
import { CurrentPagination } from "src/models/base/CurrentPagination";
import { connect } from "react-redux";
import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import { UserOnlyInfo } from "src/models/UserOnlyInfo";
import CustomDialog from "src/components/Dialog";
import UserInfoDialogBody from "./UserInfoDialogBody";
import { PaginationRequest } from "src/models/base/PaginationRequest";

interface UserListTableProps {
  users: UserOnlyInfo[];
  applyPagination: (page: number, limit: number) => void;
  pagination: CurrentPagination;
  refresh: () => void;
  selectUser: (userId: string) => void;
}

const UserListTable = (props: UserListTableProps) => {
  const u = useUtils();

  const {
    users: users,
    applyPagination: applyPagination,
    pagination: pagination,
    refresh: refresh,
    selectUser: selectUser,
  } = props;
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;

  const [tablePagination, setTablePagination] = useState<PaginationRequest>({
    page: 0,
    pageSize: 5,
  });
  const [userForDetails, setUserForDetails] = useState<UserOnlyInfo>();
  const [showInfoDialog, setShowInfoDialog] = useState<boolean>(false);

  useEffect(() => {
    applyPaginationRef.current(tablePagination.page, tablePagination.pageSize);
  }, [tablePagination]);

  const handlePageChange = (event: any, newPage: number): void => {
    setTablePagination({ ...tablePagination, page: newPage });
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTablePagination({ page: 0, pageSize: parseInt(event.target.value) });
  };

  const renderUserInfo = (userInfo: UserOnlyInfo): React.ReactElement => {
    {
      return (
        <TableRow
          hover
          key={userInfo.id}
          onClick={() => selectUser(userInfo.id)}
        >
          {!u.isMobile && (
            <TableCell align="center">
              <Typography
                variant="body1"
                gutterBottom
                noWrap
                sx={{
                  fontWeight: "bold",
                  color: "text.primary"
                }}>
                {userInfo.id}
              </Typography>
            </TableCell>
          )}
          <TableCell align="center">
            <Typography
              variant="body1"
              gutterBottom
              noWrap
              sx={{
                fontWeight: "bold",
                color: "text.primary"
              }}>
              {userInfo.email}
            </Typography>
          </TableCell>
          <TableCell align="center">
            <Typography
              variant="body1"
              gutterBottom
              noWrap
              sx={{
                fontWeight: "bold",
                color: "text.primary"
              }}>
              {userInfo.nickname}
            </Typography>
          </TableCell>
          {!u.isMobile && (
            <TableCell align="center">
              <Typography
                variant="body1"
                gutterBottom
                noWrap
                sx={{
                  fontWeight: "bold",
                  color: "text.primary"
                }}>
                {userInfo.phoneNumber}
              </Typography>
            </TableCell>
          )}
          <TableCell align="center">
            <RowActionButton
              tone="info"
              icon={<InfoIcon fontSize="small" />}
              aria-label={`${u.t("Details")} ${userInfo.email}`}
              onClick={() => {
                setUserForDetails(userInfo);
                setShowInfoDialog(true);
              }}
            />
          </TableCell>
        </TableRow>
      );
    }
  };

  return (
    <Card>
      <TableCardHeader
        title={u.t("admin_users_page__user_table_title")}
        actions={<RefreshButton aria-label={u.t("Refresh")} onClick={refresh} />}
      />
      <Divider />
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              {!u.isMobile && (
                <TableCell align="center">
                  {u.t("admin_users_page__user_table_id_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("admin_users_page__user_table_email_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("admin_users_page__user_table_nickname_column")}
              </TableCell>
              {!u.isMobile && (
                <TableCell align="center">
                  {u.t("admin_users_page__user_table_phone_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("admin_users_page__user_table_actions_column")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{users.map(renderUserInfo)}</TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={pagination.totalItemsCount}
        page={tablePagination.page}
        rowsPerPage={tablePagination.pageSize}
        rowsPerPageOptions={[5, 20, 50, 100]}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleLimitChange}
      />
      <CustomDialog
        title={u.t("admin_users_page__user_info_dialog_title")}
        open={showInfoDialog}
        onClose={() => setShowInfoDialog(false)}
        children={
          <UserInfoDialogBody
            isDialogOpen={showInfoDialog}
            closeDialog={() => setShowInfoDialog(false)}
            user={userForDetails}
          />
        }
      />
    </Card>
  );
};

const mapStateToProps = (state: any) => {
  return {
    currentLanguage: state.session.language,
    walletNumber: state.wallet.walletNumber,
  };
};

export default connect(mapStateToProps)(UserListTable);
